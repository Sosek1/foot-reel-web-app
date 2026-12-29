// The upload queue. It knows neither React nor the network: hashing, the API calls and the PUT are
// passed in.
import { isUnclear, type ApiResult } from "./api.ts";

export const MAX_FILES = 100;
/** 100 MiB, that size included; the API has the same limit. */
export const MAX_SIZE = 100 * 1024 * 1024;
const MAX_NAME = 255;
const AT_ONCE = 3;
const STALL_MS = 60_000;
/** For making a picture and sending it, both together. */
const PICTURE_MS = 15_000;
/** One entry for each repeat of a confirmation. */
const PAUSES_MS = [1000, 2000, 3000];

/** "ready" is in the bucket and not yet confirmed, so the footballer does not see it. */
export type UploadState =
	| "waiting"
	| "sending"
	| "ready"
	| "publishing"
	| "added"
	| "skipped"
	| "failed"
	| "rejected";

export type RejectReason = "type" | "size" | "empty" | "name";

export type UploadItem = {
	/** The list's own, not the server's. */
	id: string;
	name: string;
	state: UploadState;
	/** While sending. */
	percent: number;
	reason?: RejectReason;
	/** Arrived or skipped, but its picture was not made or did not arrive. */
	noPicture?: boolean;
	/** Ready, but asked for already without a clear answer: the footballer may have it. */
	unclear?: boolean;
};

/** A new clip, or one already in the pool that only takes a picture. */
export type PreparedUpload =
	| { id: string; url: string; pictureUrl: string }
	| { duplicate: true; pictureUrl: string };

export type UploadSteps<F> = {
	hash(file: F): Promise<string>;
	prepare(input: {
		name: string;
		size: number;
		sha256: string;
	}): Promise<ApiResult<PreparedUpload>>;
	/** True when the file arrived. */
	send(
		url: string,
		file: F,
		onProgress: (percent: number) => void,
		signal: AbortSignal,
	): Promise<boolean>;
	/** Makes a small picture of the file and sends it. True when it arrived. */
	picture(url: string, file: F, signal: AbortSignal): Promise<boolean>;
	confirm(
		id: string,
		input: { name: string; sha256: string; batchId: string },
	): Promise<ApiResult<unknown>>;
	/** Deletes what arrived of a file that is not wanted, unless it is in the pool after all. */
	remove(id: string): Promise<ApiResult<unknown>>;
	/** The server no longer lets this person in. */
	refused(result: ApiResult<unknown>): void;
};

function problemOf({ name, size }: { name: string; size: number }): RejectReason | undefined {
	if (!name.toLowerCase().endsWith(".mp4")) return "type";
	if (name.length > MAX_NAME) return "name";
	if (size === 0) return "empty";
	if (size > MAX_SIZE) return "size";
}

const isRefusal = (result: ApiResult<unknown>) =>
	!result.ok && (result.status === 401 || result.status === 403);

type Entry<F> = {
	file: F;
	item: UploadItem;
	/** Ends the current attempt. */
	attempt: AbortController;
	/** What the server calls the file, once it was asked for a link. */
	clipId?: string;
	sha256?: string;
};

/** Runs jobs, at most three at once, and tells when none is left. */
function createLine() {
	const jobs: (() => Promise<unknown>)[] = [];
	const idleness: (() => void)[] = [];
	let active = 0;

	function pump() {
		while (active < AT_ONCE && jobs.length > 0) {
			active++;
			void jobs.shift()!()
				.catch(() => {})
				.finally(() => {
					active--;
					pump();
				});
		}
		if (active === 0 && jobs.length === 0) for (const resolve of idleness.splice(0)) resolve();
	}

	return {
		add(...added: (() => Promise<unknown>)[]) {
			jobs.push(...added);
			pump();
		},
		idle() {
			return new Promise<void>((resolve) => {
				idleness.push(resolve);
				pump();
			});
		},
	};
}

/**
 * The files chosen for one footballer. Each goes to the bucket as soon as it is added, and reaches
 * the footballer only when all are sent together with `publish()`.
 */
export function createUpload<F extends { name: string; size: number }>(
	steps: UploadSteps<F>,
	onChange: (items: UploadItem[]) => void,
	newBatchId: () => string = () => crypto.randomUUID(),
) {
	/** In the order they were added. */
	const entries = new Map<string, Entry<F>>();
	const uploads = createLine();
	const deletions = createLine();
	let hashing: Promise<unknown> = Promise.resolve();
	let added = 0;
	/** The one batch of the sending that is not complete yet. */
	let batch: string | null = null;
	let publishing = false;
	let stopped = false;

	const items = () => [...entries.values()].map((entry) => entry.item);
	const emit = () => onChange(items());

	/** Nothing is said about a file that is no longer on the list. */
	function change(entry: Entry<F>, changes: Partial<UploadItem>) {
		if (entries.get(entry.item.id) !== entry) return;
		entry.item = { ...entry.item, ...changes };
		emit();
	}

	const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

	function stop() {
		stopped = true;
		for (const entry of entries.values()) entry.attempt.abort();
	}

	function refuse(result: ApiResult<unknown>) {
		if (stopped) return;
		stop();
		steps.refused(result);
	}

	/** One at a time, so memory holds one clip. */
	function hashInTurn(file: F, signal: AbortSignal) {
		const turn = hashing.then(() => (signal.aborted ? "" : steps.hash(file)));
		hashing = turn.catch(() => {});
		return turn;
	}

	/** Gives up when nothing moves for a minute, or when the whole upload stops. */
	async function sendWatched(url: string, entry: Entry<F>, signal: AbortSignal) {
		const abort = new AbortController();
		let timer: ReturnType<typeof setTimeout> | undefined;
		const watch = () => {
			clearTimeout(timer);
			timer = setTimeout(() => abort.abort(), STALL_MS);
		};
		const stop = () => abort.abort();
		signal.addEventListener("abort", stop);
		const aborted = new Promise<false>((resolve) => {
			abort.signal.addEventListener("abort", () => resolve(false));
		});
		watch();
		try {
			const sent = steps.send(
				url,
				entry.file,
				(percent) => {
					watch();
					if (!abort.signal.aborted) change(entry, { percent });
				},
				abort.signal,
			);
			return await Promise.race([sent, aborted]);
		} finally {
			clearTimeout(timer);
			signal.removeEventListener("abort", stop);
		}
	}

	/** Never decides a file's outcome: a failure, a stop and a timeout all just mean no picture. */
	async function sendPicture(url: string, file: F, signal: AbortSignal) {
		const abort = new AbortController();
		const stop = () => abort.abort();
		const timer = setTimeout(stop, PICTURE_MS);
		signal.addEventListener("abort", stop);
		const aborted = new Promise<false>((resolve) => {
			abort.signal.addEventListener("abort", () => resolve(false));
		});
		try {
			return await Promise.race([steps.picture(url, file, abort.signal), aborted]);
		} catch {
			return false;
		} finally {
			clearTimeout(timer);
			signal.removeEventListener("abort", stop);
		}
	}

	/** The file's outcome, or undefined when it was removed or the upload stopped on the way. */
	async function upload(entry: Entry<F>, signal: AbortSignal): Promise<UploadState | undefined> {
		const { file } = entry;
		const sha256 = await hashInTurn(file, signal);
		if (signal.aborted) return;
		// Asked for just before the file goes, so the link does not expire while it waits.
		const prepared = await steps.prepare({ name: file.name, size: file.size, sha256 });
		if (signal.aborted) return;
		if (!prepared.ok) {
			if (isRefusal(prepared)) return void refuse(prepared);
			return "failed";
		}
		const { data } = prepared;
		if (!("duplicate" in data)) {
			entry.clipId = data.id;
			entry.sha256 = sha256;
			const sent = await sendWatched(data.url, entry, signal);
			if (signal.aborted) return;
			if (!sent) return "failed";
		}
		const pictured = await sendPicture(data.pictureUrl, file, signal);
		if (signal.aborted) return;
		if (!pictured) change(entry, { noPicture: true });
		return "duplicate" in data ? "skipped" : "ready";
	}

	/** Takes its turn in the line, unless the file has left the list by then. */
	function queue(entry: Entry<F>) {
		return async () => {
			const { signal } = entry.attempt;
			if (signal.aborted) return;
			change(entry, { state: "sending", percent: 0 });
			const state = await upload(entry, signal).catch(() => "failed" as const);
			if (state && !signal.aborted) change(entry, { state });
		};
	}

	/** The file's state after asking for it to be added to the pool. */
	async function confirm(entry: Entry<F>, batchId: string): Promise<UploadState> {
		const input = { name: entry.file.name, sha256: entry.sha256!, batchId };
		for (let repeat = 0; ; repeat++) {
			const confirmed = await steps.confirm(entry.clipId!, input);
			if (stopped) return "ready";
			if (confirmed.ok) return "added";
			if (isRefusal(confirmed)) {
				refuse(confirmed);
				return "ready";
			}
			// The same content went in under another ID meanwhile; this copy goes, with its picture.
			if (confirmed.error === "duplicate") return "skipped";
			if (!isUnclear(confirmed)) return "failed";
			const wait = PAUSES_MS[repeat];
			// Still unknown: the next sending asks again, which is safe.
			if (wait === undefined) return "ready";
			await pause(wait);
			if (stopped) return "ready";
		}
	}

	function deleteArrived(entry: Entry<F>) {
		const { clipId } = entry;
		entry.clipId = undefined;
		// What is in the pool stays there.
		if (!clipId || entry.item.state === "added" || entry.item.state === "skipped") return;
		deletions.add(() => steps.remove(clipId));
	}

	function drop(entry: Entry<F>) {
		entry.attempt.abort();
		entries.delete(entry.item.id);
		deleteArrived(entry);
	}

	return {
		/**
		 * Appends files and starts on them. False when the list would grow past the limit, and then
		 * none of them is taken. The promise ends when nothing is on its way.
		 */
		add(files: F[]): Promise<void> | false {
			if (publishing) return Promise.resolve();
			// What is sent already is no longer part of the list.
			const listed = items().filter((item) => item.state !== "added").length;
			if (listed + files.length > MAX_FILES) return false;
			const waiting: Entry<F>[] = [];
			for (const file of files) {
				const reason = problemOf(file);
				const item: UploadItem = {
					id: `file-${++added}`,
					name: file.name,
					percent: 0,
					reason,
					state: reason ? "rejected" : "waiting",
				};
				const entry = { file, item, attempt: new AbortController() };
				entries.set(item.id, entry);
				if (!reason) waiting.push(entry);
			}
			emit();
			uploads.add(...waiting.map(queue));
			return uploads.idle();
		},
		/** Runs a failed file again from the start. */
		retry(id: string): Promise<void> {
			const entry = entries.get(id);
			if (publishing || stopped || entry?.item.state !== "failed") return Promise.resolve();
			deleteArrived(entry);
			entry.attempt = new AbortController();
			change(entry, { state: "waiting", percent: 0, noPicture: false });
			uploads.add(queue(entry));
			return uploads.idle();
		},
		/** Stops the file, takes it off the list and has what arrived of it deleted. */
		remove(id: string) {
			const entry = entries.get(id);
			if (publishing || !entry) return;
			drop(entry);
			emit();
		},
		/** Removes everything. The promise ends when the deletions have. */
		clear(): Promise<void> {
			if (publishing) return Promise.resolve();
			for (const entry of [...entries.values()]) drop(entry);
			emit();
			return deletions.idle();
		},
		/** Takes off the list what needs no more attention; failed files stay. */
		tidy() {
			if (publishing) return;
			for (const [id, { item }] of entries) {
				if (["added", "skipped", "rejected"].includes(item.state)) entries.delete(id);
			}
			emit();
		},
		/** Sends the footballer every file that is ready, once none is still on its way. */
		async publish(): Promise<void> {
			const all = [...entries.values()];
			const busy = all.some(({ item }) => item.state === "waiting" || item.state === "sending");
			const ready = all.filter(({ item }) => item.state === "ready");
			if (publishing || stopped || busy || ready.length === 0) return;
			publishing = true;
			const batchId = (batch ??= newBatchId());
			const line = createLine();
			line.add(
				...ready.map((entry) => async () => {
					if (stopped) return;
					change(entry, { state: "publishing" });
					const state = await confirm(entry, batchId).catch(() => "ready" as const);
					const gone = state === "skipped" || state === "failed";
					change(entry, {
						state,
						unclear: state === "ready",
						...(gone ? { noPicture: false } : {}),
					});
				}),
			);
			await line.idle();
			publishing = false;
			if (!items().some((item) => item.state === "ready")) batch = null;
			emit();
		},
		/** Stops what is on its way, for good. */
		stop,
	};
}

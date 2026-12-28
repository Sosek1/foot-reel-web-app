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

export type UploadState = "waiting" | "sending" | "added" | "skipped" | "failed" | "rejected";

export type RejectReason = "type" | "size" | "empty" | "name";

export type UploadItem = {
	name: string;
	state: UploadState;
	/** While sending. */
	percent: number;
	reason?: RejectReason;
	/** Added or skipped, but its picture was not made or did not arrive. */
	noPicture?: boolean;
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

/** One selection of files: one batch in the pool. */
export function createUpload<F extends { name: string; size: number }>(
	files: F[],
	batchId: string,
	steps: UploadSteps<F>,
	onChange: (items: UploadItem[]) => void,
) {
	const items: UploadItem[] = files.map((file) => {
		const reason = problemOf(file);
		return { name: file.name, percent: 0, reason, state: reason ? "rejected" : "waiting" };
	});
	const stopping = new AbortController();
	let hashing: Promise<unknown> = Promise.resolve();

	function change(index: number, changes: Partial<UploadItem>) {
		items[index] = { ...items[index]!, ...changes };
		onChange([...items]);
	}

	/** One at a time, so memory holds one clip. */
	function hashInTurn(file: F) {
		const turn = hashing.then(() => (stopping.signal.aborted ? "" : steps.hash(file)));
		hashing = turn.catch(() => {});
		return turn;
	}

	/** Gives up when nothing moves for a minute, or when the whole upload stops. */
	async function sendWatched(url: string, file: F, index: number) {
		const abort = new AbortController();
		let timer: ReturnType<typeof setTimeout> | undefined;
		const watch = () => {
			clearTimeout(timer);
			timer = setTimeout(() => abort.abort(), STALL_MS);
		};
		const stop = () => abort.abort();
		stopping.signal.addEventListener("abort", stop);
		const aborted = new Promise<false>((resolve) => {
			abort.signal.addEventListener("abort", () => resolve(false));
		});
		watch();
		try {
			const sent = steps.send(
				url,
				file,
				(percent) => {
					watch();
					if (!abort.signal.aborted) change(index, { percent });
				},
				abort.signal,
			);
			return await Promise.race([sent, aborted]);
		} finally {
			clearTimeout(timer);
			stopping.signal.removeEventListener("abort", stop);
		}
	}

	/** Never decides a file's outcome: a failure, a stop and a timeout all just mean no picture. */
	async function sendPicture(url: string, file: F) {
		const abort = new AbortController();
		const stop = () => abort.abort();
		const timer = setTimeout(stop, PICTURE_MS);
		stopping.signal.addEventListener("abort", stop);
		const aborted = new Promise<false>((resolve) => {
			abort.signal.addEventListener("abort", () => resolve(false));
		});
		try {
			return await Promise.race([steps.picture(url, file, abort.signal), aborted]);
		} catch {
			return false;
		} finally {
			clearTimeout(timer);
			stopping.signal.removeEventListener("abort", stop);
		}
	}

	const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

	function refuse(result: ApiResult<unknown>) {
		if (stopping.signal.aborted) return;
		stopping.abort();
		steps.refused(result);
	}

	/** The file's outcome, or undefined when the upload stopped on the way. */
	async function upload(file: F, index: number): Promise<UploadState | undefined> {
		const stopped = () => stopping.signal.aborted;
		const sha256 = await hashInTurn(file);
		if (stopped()) return;
		// Asked for just before the file goes, so the link does not expire while it waits.
		const prepared = await steps.prepare({ name: file.name, size: file.size, sha256 });
		if (stopped()) return;
		if (!prepared.ok) {
			if (isRefusal(prepared)) return void refuse(prepared);
			return "failed";
		}
		const { data } = prepared;
		if (!("duplicate" in data)) {
			const sent = await sendWatched(data.url, file, index);
			if (stopped()) return;
			if (!sent) return "failed";
		}
		const pictured = await sendPicture(data.pictureUrl, file);
		if (stopped()) return;
		/** The file is in the pool, with or without a picture. */
		const inPool = (state: "added" | "skipped") => {
			if (!pictured) change(index, { noPicture: true });
			return state;
		};
		if ("duplicate" in data) return inPool("skipped");

		const input = { name: file.name, sha256, batchId };
		for (let repeat = 0; ; repeat++) {
			const confirmed = await steps.confirm(data.id, input);
			if (stopped()) return;
			if (confirmed.ok) return inPool("added");
			if (isRefusal(confirmed)) return void refuse(confirmed);
			// The same content went in under another ID meanwhile; this picture goes with our copy.
			if (confirmed.error === "duplicate") return "skipped";
			const wait = PAUSES_MS[repeat];
			if (!isUnclear(confirmed) || wait === undefined) return "failed";
			await pause(wait);
			if (stopped()) return;
		}
	}

	async function run() {
		const queue = items.flatMap(({ state }, index) => (state === "waiting" ? [index] : []));
		onChange([...items]);
		async function worker() {
			for (;;) {
				const index = stopping.signal.aborted ? undefined : queue.shift();
				if (index === undefined) return;
				change(index, { state: "sending", percent: 0 });
				const state = await upload(files[index]!, index).catch(() => "failed" as const);
				if (state) change(index, { state });
			}
		}
		await Promise.all(Array.from({ length: AT_ONCE }, worker));
	}

	return {
		run,
		/** Runs the failed files again from the start, in the same batch. */
		retry() {
			items.forEach((item, index) => {
				if (item.state === "failed") items[index] = { ...item, state: "waiting", percent: 0 };
			});
			return run();
		},
		stop: () => stopping.abort(),
	};
}

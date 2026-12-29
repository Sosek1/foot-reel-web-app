// The one reel on its way to one order. It knows neither React nor the network: the API calls and
// the PUT are passed in.
import { isUnclear, type ApiResult } from "./api.ts";
import { PAUSES_MS, pictured, watched } from "./sending.ts";

export type ReelUpload = {
	orderId: string;
	/** "unclear": the footballer may or may not have it. */
	state: "sending" | "publishing" | "unclear" | "failed" | "sent";
	/** While sending. */
	percent: number;
};

export type ReelUploadSteps<F> = {
	prepare(
		orderId: string,
		input: { name: string; size: number },
	): Promise<ApiResult<{ id: string; url: string; pictureUrl: string }>>;
	/** True when the file arrived. */
	send(
		url: string,
		file: F,
		onProgress: (percent: number) => void,
		signal: AbortSignal,
	): Promise<boolean>;
	/** Makes a small picture of the file and sends it. True when it arrived. */
	picture(url: string, file: F, signal: AbortSignal): Promise<boolean>;
	confirm(orderId: string, reelId: string, input: { name: string }): Promise<ApiResult<unknown>>;
	/** Deletes what arrived, unless the footballer has it after all. */
	remove(orderId: string, reelId: string): Promise<ApiResult<unknown>>;
	/** The server no longer lets this person in. */
	refused(result: ApiResult<unknown>): void;
};

type Entry<F> = {
	file: F;
	upload: ReelUpload;
	attempt: AbortController;
	/** What the server calls the file, once it was asked for a link. */
	reelId?: string;
};

const isRefusal = (result: ApiResult<unknown>) =>
	!result.ok && (result.status === 401 || result.status === 403);

export function createReelUpload<F extends { name: string; size: number }>(
	steps: ReelUploadSteps<F>,
	onChange: (current: ReelUpload | null) => void,
) {
	let entry: Entry<F> | null = null;
	let stopped = false;
	let cancelling = false;

	function set(own: Entry<F> | null) {
		entry = own;
		onChange(own?.upload ?? null);
	}

	/** Nothing is said about an upload that was dropped. */
	function change(own: Entry<F>, changes: Partial<ReelUpload>) {
		if (entry !== own) return;
		own.upload = { ...own.upload, ...changes };
		onChange(own.upload);
	}

	function stop() {
		stopped = true;
		entry?.attempt.abort();
	}

	function refuse(result: ApiResult<unknown>) {
		if (stopped) return;
		stop();
		steps.refused(result);
	}

	async function publish(own: Entry<F>) {
		change(own, { state: "publishing" });
		for (let repeat = 0; ; repeat++) {
			const confirmed = await steps.confirm(own.upload.orderId, own.reelId!, {
				name: own.file.name,
			});
			if (stopped) return;
			if (confirmed.ok) return change(own, { state: "sent" });
			if (isRefusal(confirmed)) return refuse(confirmed);
			if (!isUnclear(confirmed)) return change(own, { state: "failed" });
			const wait = PAUSES_MS[repeat];
			if (wait === undefined) return change(own, { state: "unclear" });
			await new Promise((resolve) => setTimeout(resolve, wait));
			if (stopped) return;
		}
	}

	async function upload(own: Entry<F>) {
		const { file } = own;
		const { signal } = own.attempt;
		const { orderId } = own.upload;
		const prepared = await steps.prepare(orderId, { name: file.name, size: file.size });
		if (signal.aborted) return;
		if (!prepared.ok) {
			if (isRefusal(prepared)) return refuse(prepared);
			return change(own, { state: "failed" });
		}
		const { id, url, pictureUrl } = prepared.data;
		own.reelId = id;
		const sent = await watched(
			(onProgress, watching) => steps.send(url, file, onProgress, watching),
			(percent) => change(own, { percent }),
			signal,
		);
		if (signal.aborted) return;
		if (!sent) return change(own, { state: "failed" });
		await pictured((watching) => steps.picture(pictureUrl, file, watching), signal);
		if (signal.aborted) return;
		await publish(own);
	}

	/** Puts a new upload in the place of a finished or failed one, whose file is taken back first. */
	async function begin(orderId: string, file: F) {
		const before = entry;
		const own: Entry<F> = {
			file,
			upload: { orderId, state: "sending", percent: 0 },
			attempt: new AbortController(),
		};
		set(own);
		if (before?.upload.state === "failed" && before.reelId) {
			await steps.remove(before.upload.orderId, before.reelId);
			if (own.attempt.signal.aborted) return;
		}
		await upload(own).catch(() => change(own, { state: "failed" }));
	}

	const unfinished = () =>
		entry !== null && ["sending", "publishing", "unclear"].includes(entry.upload.state);

	return {
		current: () => entry?.upload ?? null,
		/** Does nothing while another upload is unfinished. */
		async start(orderId: string, file: F) {
			if (stopped || unfinished()) return;
			await begin(orderId, file);
		},
		/** From "unclear" asks again; from "failed" starts over under a new ID. */
		async retry() {
			const own = entry;
			if (!own || stopped || cancelling) return;
			if (own.upload.state === "unclear") await publish(own);
			else if (own.upload.state === "failed") await begin(own.upload.orderId, own.file);
		},
		/** Stops the reel and takes back what arrived. False when the footballer may get or has it. */
		async cancel(): Promise<boolean> {
			const own = entry;
			if (!own) return true;
			const { state, orderId } = own.upload;
			if (state === "publishing" || state === "sent" || cancelling) return false;
			own.attempt.abort();
			if (state !== "unclear") {
				set(null);
				if (own.reelId) {
					const removed = await steps.remove(orderId, own.reelId);
					if (isRefusal(removed)) refuse(removed);
				}
				return true;
			}
			// A confirmation may have arrived, so only the server knows whether it can be stopped.
			cancelling = true;
			const removed = await steps.remove(orderId, own.reelId!);
			cancelling = false;
			if (removed.ok) {
				if (entry === own) set(null);
				return true;
			}
			if (isRefusal(removed)) refuse(removed);
			else if (removed.error === "in_use") change(own, { state: "sent" });
			return false;
		},
		/** Once the order shows what was sent. */
		forget() {
			if (entry?.upload.state === "sent") set(null);
		},
		/** Stops what is on its way, for good. */
		stop,
	};
}

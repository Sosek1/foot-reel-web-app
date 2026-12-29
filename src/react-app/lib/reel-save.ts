// Saving one finished reel: which buttons a device gets, and the way of the file from the link to
// the phone's share window. Without React or the network inside.
import type { ApiResult } from "./api.ts";
import { watched } from "./sending.ts";

/** Chromium shares no more than this, and `canShare` does not say so. */
export const MAX_SHARED_SIZE = 50 * 1024 * 1024;

/** What the texts follow. A Mac is a computer. */
export type Device = "apple" | "phone" | "computer";
export type Way = "apple" | "both" | "download";

export function saveWay(
	userAgent: string,
	touchPoints: number,
	canShare: boolean,
): { way: Way; device: Device } {
	// An iPad may present itself as a Mac, which has no touch screen.
	const apple =
		/iPhone|iPod|iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1);
	const device = apple ? "apple" : /Android|Mobi/.test(userAgent) ? "phone" : "computer";
	return { way: !canShare ? "download" : apple ? "apple" : "both", device };
}

export function canShareFiles(browser: { canShare?: (data: { files: File[] }) => boolean }) {
	try {
		const file = new File([], "rolka.mp4", { type: "video/mp4" });
		return browser.canShare?.({ files: [file] }) === true;
	} catch {
		return false;
	}
}

export type ReelDownload = { id: string; url: string; name: string; size: number };

export type ReelSaveSteps<F> = {
	link: () => Promise<ApiResult<ReelDownload>>;
	/** The file, or null when the bucket did not give it. Reports the bytes read so far. */
	read: (
		link: ReelDownload,
		onBytes: (bytes: number) => void,
		signal: AbortSignal,
	) => Promise<F | null>;
	share: (file: F) => Promise<void>;
	/** Lets the browser take the download over. */
	save: (url: string) => void;
	/** Whether the share window may still open for the last tap. */
	tapCounts: () => boolean;
	gone: () => void;
	refused: (result: ApiResult<unknown>) => void;
};

type Action = "share" | "download";

export type ReelSave =
	| { state: "idle" | "ready" | "sharing" | "asking" | "started" | "too_big" }
	| { state: "fetching"; percent: number }
	| { state: "failed"; action: Action };

const nameOf = (error: unknown) => (error as Error | undefined)?.name;

/** One reel of one order. A replaced reel needs a new one of these. */
export function createReelSave<F extends { size: number }>(
	{ reelId, apple }: { reelId: string; apple: boolean },
	steps: ReelSaveSteps<F>,
	onChange: (current: ReelSave) => void,
) {
	let current: ReelSave = { state: "idle" };
	let file: F | null = null;
	/** The latest tap's. Whatever an earlier one still answers is ignored. */
	let attempt = new AbortController();
	let stopped = false;

	function set(next: ReelSave) {
		current = next;
		onChange(next);
	}

	function begin() {
		attempt.abort();
		attempt = new AbortController();
		return attempt.signal;
	}

	const busy = () => stopped || current.state === "fetching" || current.state === "asking";

	/** The link, or null after saying why there is none. */
	async function ask(action: Action, signal: AbortSignal) {
		const answer = await steps.link().catch(() => null);
		if (signal.aborted) return null;
		if (answer?.ok && answer.data.id === reelId) return answer.data;
		if (answer?.ok || answer?.status === 404) {
			set({ state: "idle" });
			steps.gone();
		} else if (answer?.status === 401 || answer?.status === 403) {
			set({ state: "idle" });
			steps.refused(answer);
		} else {
			set({ state: "failed", action });
		}
		return null;
	}

	/** Calls the share window before anything is awaited: it opens only inside the tap. */
	async function open(own: F, signal: AbortSignal, afterFetch: boolean) {
		try {
			const shared = steps.share(own);
			set({ state: "sharing" });
			await shared;
			if (!signal.aborted) set({ state: "idle" });
		} catch (error) {
			if (signal.aborted) return;
			const name = nameOf(error);
			if (name === "AbortError") set({ state: "idle" });
			// Right after a fetch it means that the tap was too long ago.
			else if (name === "NotAllowedError" && afterFetch) set({ state: "ready" });
			else {
				console.error("Sharing failed", name);
				set({ state: "failed", action: "share" });
			}
		}
	}

	async function read(link: ReelDownload, signal: AbortSignal) {
		let read: F | null = null;
		try {
			await watched(
				async (onProgress, abort) => {
					read = await steps.read(
						link,
						(bytes) => onProgress(Math.min(100, Math.floor((bytes * 100) / link.size))),
						abort,
					);
					return read !== null;
				},
				(percent) => {
					if (!signal.aborted) set({ state: "fetching", percent });
				},
				signal,
			);
		} catch (error) {
			// Only the error's name: a message can hold the link.
			console.error("Reading the reel failed", nameOf(error));
			return null;
		}
		return read as F | null;
	}

	return {
		current: () => current,
		async share() {
			if (busy()) return;
			const signal = begin();
			if (file) return open(file, signal, false);
			set({ state: "fetching", percent: 0 });
			const link = await ask("share", signal);
			if (!link) return;
			if (!apple && link.size > MAX_SHARED_SIZE) return set({ state: "too_big" });
			const own = await read(link, signal);
			if (signal.aborted) return;
			if (!own || own.size !== link.size) return set({ state: "failed", action: "share" });
			file = own;
			if (!steps.tapCounts()) return set({ state: "ready" });
			return open(own, signal, true);
		},
		/** Never fetches the file. */
		async download() {
			if (busy()) return;
			const signal = begin();
			set({ state: "asking" });
			const link = await ask("download", signal);
			if (!link) return;
			steps.save(link.url);
			set({ state: "started" });
		},
		/** Stops a fetch, with nothing kept. */
		cancel() {
			if (current.state !== "fetching") return;
			attempt.abort();
			set({ state: "idle" });
		},
		/** For leaving the order: nothing is shared or said afterwards. */
		stop() {
			stopped = true;
			attempt.abort();
			file = null;
		},
	};
}

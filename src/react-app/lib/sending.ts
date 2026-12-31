// How one file goes to the bucket, for the clips' queue and for a reel: the check of its name and
// size, the watched PUT and the picture that may not come.

/** 100 MiB, that size included; the API has the same limit. */
export const MAX_SIZE = 100 * 1024 * 1024;
const MAX_NAME = 255;
const STALL_MS = 60_000;
/** For making a picture and sending it, both together. */
const PICTURE_MS = 15_000;
/** One entry for each repeat of a confirmation. */
export const PAUSES_MS = [1000, 2000, 3000];

export type RejectReason = "type" | "size" | "empty" | "name";

export const REASONS: Record<RejectReason, string> = {
	type: "To nie jest plik .mp4",
	size: "Większy niż 100 MB",
	empty: "Pusty plik",
	name: "Za długa nazwa",
};

export function problemOf({ name, size }: { name: string; size: number }): RejectReason | undefined {
	if (!name.toLowerCase().endsWith(".mp4")) return "type";
	if (name.length > MAX_NAME) return "name";
	if (size === 0) return "empty";
	if (size > MAX_SIZE) return "size";
}

/**
 * What a drop on the reel's place means: nothing without files, else one file to check or why none
 * is taken. A drop passes by the input's `accept`, so this is the only filter before the check.
 */
export function takeDrop(files: readonly File[]): { file: File } | { refusal: string } | null {
	const [file, ...rest] = files;
	if (!file) return null;
	if (rest.length > 0) return { refusal: "Upuść jeden plik." };
	const problem = problemOf(file);
	return problem ? { refusal: REASONS[problem] } : { file };
}

/** Runs a sending. Gives up when nothing moves for a minute, or when `signal` aborts. */
export async function watched(
	send: (onProgress: (percent: number) => void, signal: AbortSignal) => Promise<boolean>,
	onProgress: (percent: number) => void,
	signal: AbortSignal,
) {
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
		const sent = send((percent) => {
			watch();
			if (!abort.signal.aborted) onProgress(percent);
		}, abort.signal);
		return await Promise.race([sent, aborted]);
	} finally {
		clearTimeout(timer);
		signal.removeEventListener("abort", stop);
	}
}

/** Never decides a file's outcome: a failure, a stop and a timeout all just mean no picture. */
export async function pictured(
	send: (signal: AbortSignal) => Promise<boolean>,
	signal: AbortSignal,
) {
	const abort = new AbortController();
	const stop = () => abort.abort();
	const timer = setTimeout(stop, PICTURE_MS);
	signal.addEventListener("abort", stop);
	const aborted = new Promise<false>((resolve) => {
		abort.signal.addEventListener("abort", () => resolve(false));
	});
	try {
		return await Promise.race([send(abort.signal), aborted]);
	} catch {
		return false;
	} finally {
		clearTimeout(timer);
		signal.removeEventListener("abort", stop);
	}
}

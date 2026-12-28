export const TIMED_OUT = Symbol("timed out");

/** Gives up waiting after `ms`. The work itself is not cancelled. */
export async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T | typeof TIMED_OUT> {
	let cancel = () => {};
	const limit = new Promise<typeof TIMED_OUT>((resolve) => {
		const timer = setTimeout(() => resolve(TIMED_OUT), ms);
		cancel = () => clearTimeout(timer);
	});
	try {
		return await Promise.race([work, limit]);
	} finally {
		cancel();
	}
}

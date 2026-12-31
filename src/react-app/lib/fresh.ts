// Data that is fetched again while it is on the screen, apart from the screen: no React, DOM or
// clock. A load is either asked for by the person (the first one, "Spróbuj ponownie") or made in
// the background. Only one that was asked for may leave the screen on a refusal: a refresh nobody
// asked for must not take away a password shown once or files not sent yet.
import type { ApiResult } from "./api.ts";

export type Fresh<T> =
	| { kind: "loading" }
	| { kind: "failed" }
	/** `stale`: the last refresh failed, so what is shown may be old. */
	| { kind: "loaded"; data: T; stale: boolean; retrying: boolean };

export function createFresh<T>(
	fetch: () => Promise<ApiResult<T>>,
	/** Leaves the screen on 401 or 403, and then answers true. */
	onRefused: (result: ApiResult<T>) => boolean,
	/** What to show in place of the data on the screen, when more than the new answer decides. */
	merge: (old: T, next: T) => T = (_, next) => next,
) {
	let state: Fresh<T> = { kind: "loading" };
	/** Answers can come out of order, and only the newest counts. */
	let newest = 0;
	/** A load that was asked for and has no answer yet. One that overtakes it takes this over. */
	let owed = false;
	/** A refresh is about to start, and takes in every other one asked for in the same moment. */
	let planned = false;
	const listeners = new Set<() => void>();

	function show(next: Fresh<T>) {
		state = next;
		for (const listener of listeners) listener();
	}

	function load(asked: boolean) {
		const own = ++newest;
		owed ||= asked;
		void fetch().then((result) => {
			if (own !== newest) return;
			const mayLeave = owed;
			owed = false;
			if (result.ok) {
				const data = state.kind === "loaded" ? merge(state.data, result.data) : result.data;
				show({ kind: "loaded", data, stale: false, retrying: false });
			} else if (mayLeave && onRefused(result)) return;
			else if (state.kind !== "loaded") show({ kind: "failed" });
			else show({ ...state, stale: true, retrying: false });
		});
	}

	return {
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		snapshot: () => state,
		load,
		/** In the background. One screen closing can be several reasons at once, but one request. */
		refresh() {
			if (planned) return;
			planned = true;
			queueMicrotask(() => {
				planned = false;
				load(false);
			});
		},
		/** "Spróbuj ponownie", over a failed load or over stale data. */
		retry() {
			show(state.kind === "loaded" ? { ...state, retrying: true } : { kind: "loading" });
			load(true);
		},
		/** Shows it as loading again: what is on the screen can no longer be trusted at all. */
		anew() {
			show({ kind: "loading" });
			load(false);
		},
	};
}

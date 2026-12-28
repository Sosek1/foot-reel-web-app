// The rules of saving clips: what is shown as saved, what is sent and what waits. It knows neither
// React nor the network; storage and the request are passed in.
import type { ApiResult } from "./api.ts";

/** Longer than this, and the footballer is told that the clip is not saved yet. */
const SLOW_MS = 3000;

export type MarkStorage = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">;

export type Trouble = "offline" | "server" | null;

export type MarksSnapshot = { saved: ReadonlySet<string>; trouble: Trouble };

/** A tap the server has not confirmed. The token tells apart taps on one clip. */
type Tap = { saved: boolean; token: string };

export function createMarks({
	account,
	storage,
	send,
	onRefused,
}: {
	account: string;
	/** Null where the browser gives none. */
	storage: MarkStorage | null;
	send: (clipId: string, saved: boolean) => Promise<ApiResult<unknown>>;
	onRefused: (status: 401 | 403) => void;
}) {
	/** One key for each account and clip, so two open tabs do not overwrite each other. */
	const prefix = `foot-reel-mark:${account}:`;
	const write = (tap: Tap) => `${tap.saved ? 1 : 0}:${tap.token}`;

	/** Storage may be blocked or full; the taps then last as long as the page. */
	function attempt<T>(work: (store: MarkStorage) => T): T | undefined {
		try {
			return storage ? work(storage) : undefined;
		} catch {
			return undefined;
		}
	}

	const waiting = new Map<string, Tap>();
	attempt((store) => {
		for (let i = 0; i < store.length; i++) {
			const key = store.key(i);
			if (!key?.startsWith(prefix)) continue;
			const [saved, token = ""] = (store.getItem(key) ?? "").split(":");
			waiting.set(key.slice(prefix.length), { saved: saved === "1", token });
		}
	});

	/** The server's list, and when it was asked for. */
	let listed: ReadonlySet<string> = new Set();
	let listedAt = 0;
	/** Confirmed taps that the newest list may not know of yet. */
	const confirmed = new Map<string, { saved: boolean; at: number }>();
	/** Counts confirmations and lists, to tell which came first. */
	let time = 0;

	const jobs: (() => Promise<void>)[] = [];
	const listeners = new Set<() => void>();
	let trouble: Trouble = null;
	let busy = false;
	/** After a failure, until something gives a reason to try again. */
	let paused = false;
	let running = false;
	let snapshot: MarksSnapshot | null = null;

	function changed() {
		snapshot = null;
		for (const listener of listeners) listener();
	}

	/** Forgets a tap, unless it was made again meanwhile, here or in another tab. */
	function settle(clipId: string, tap: Tap) {
		if (waiting.get(clipId)?.token !== tap.token) return;
		waiting.delete(clipId);
		attempt((store) => {
			if (store.getItem(prefix + clipId) === write(tap)) store.removeItem(prefix + clipId);
		});
	}

	async function sendTap(clipId: string, tap: Tap) {
		const slow = setTimeout(() => {
			trouble ??= "offline";
			changed();
		}, SLOW_MS + 1);
		const result = await send(clipId, tap.saved);
		clearTimeout(slow);
		if (result.ok) {
			confirmed.set(clipId, { saved: tap.saved, at: ++time });
			settle(clipId, tap);
			trouble = null;
		} else if (result.status === 404) {
			// The clip is gone.
			settle(clipId, tap);
			trouble = null;
		} else if (result.status === 401 || result.status === 403) {
			paused = true;
			onRefused(result.status);
		} else {
			paused = true;
			trouble = result.status === 0 ? "offline" : "server";
		}
		changed();
	}

	/** One request at a time: a job first, then the oldest waiting tap. */
	async function pump() {
		if (busy) return;
		busy = true;
		for (;;) {
			const job = jobs.shift();
			if (job) {
				await job();
				continue;
			}
			const next = running && !paused ? waiting.entries().next().value : undefined;
			if (!next) break;
			await sendTap(...next);
		}
		busy = false;
	}

	function resume() {
		paused = false;
		if (waiting.size === 0 && trouble) {
			trouble = null;
			changed();
		}
		void pump();
	}

	return {
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		/** The same object until something changes. */
		snapshot(): MarksSnapshot {
			if (!snapshot) {
				const saved = new Set(listed);
				const over = (clipId: string, on: boolean) =>
					on ? saved.add(clipId) : saved.delete(clipId);
				for (const [clipId, tap] of confirmed) over(clipId, tap.saved);
				for (const [clipId, tap] of waiting) over(clipId, tap.saved);
				snapshot = { saved, trouble };
			}
			return snapshot;
		},
		/** Shown at once and kept on the phone before its request goes. */
		tap(clipId: string, saved: boolean) {
			const tap = { saved, token: crypto.randomUUID() };
			waiting.set(clipId, tap);
			attempt((store) => store.setItem(prefix + clipId, write(tap)));
			changed();
			resume();
		},
		/** Taken before a list is asked for, and given back with its answer. */
		ticket: () => ++time,
		list(savedIds: string[], ticket: number) {
			if (ticket < listedAt) return;
			listed = new Set(savedIds);
			listedAt = ticket;
			for (const [clipId, tap] of confirmed) if (tap.at < ticket) confirmed.delete(clipId);
			changed();
		},
		/** Something else for the same queue: ahead of waiting taps, tried once, also when paused. */
		run<T>(job: () => Promise<T>) {
			return new Promise<T>((resolve, reject) => {
				jobs.push(() => job().then(resolve, reject));
				void pump();
			});
		},
		/** Tries the waiting taps again. */
		resume,
		start() {
			running = true;
			resume();
		},
		/** Nothing more is sent by itself. */
		stop() {
			running = false;
		},
	};
}

export type Marks = ReturnType<typeof createMarks>;

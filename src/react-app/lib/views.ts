// Which clips were watched: known at once on the phone, sent in the background, never a message.
// Apart from the queue of saves, so that a view delays neither a bookmark nor an order. It knows
// neither React nor the network; storage and the request are passed in.
import type { ApiResult } from "./api.ts";
import type { MarkStorage } from "./marks.ts";

export type ViewStorage = MarkStorage;

export function createViews({
	account,
	storage,
	send,
	onRefused,
}: {
	account: string;
	/** Null where the browser gives none. */
	storage: ViewStorage | null;
	send: (clipId: string) => Promise<ApiResult<unknown>>;
	onRefused: (status: 401 | 403) => void;
}) {
	/** One key for each account and clip, so two open tabs do not overwrite each other. */
	const prefix = `foot-reel-view:${account}:`;

	/** Storage may be blocked or full; the views then last as long as the page. */
	function attempt(work: (store: ViewStorage) => void) {
		try {
			if (storage) work(storage);
		} catch {
			// Nothing to tell: a view is not something the footballer did.
		}
	}

	const waiting = new Set<string>();
	attempt((store) => {
		for (let i = 0; i < store.length; i++) {
			const key = store.key(i);
			if (key?.startsWith(prefix)) waiting.add(key.slice(prefix.length));
		}
	});

	/** Only grows: a late list never makes a clip new again. */
	let watched: ReadonlySet<string> = new Set(waiting);
	const listeners = new Set<() => void>();
	let busy = false;
	/** After a failure, until something gives a reason to try again. */
	let paused = false;
	let running = false;

	/** A new set each time, so that the same object means that nothing changed. */
	function add(clipIds: string[]) {
		if (clipIds.every((id) => watched.has(id))) return false;
		watched = new Set([...watched, ...clipIds]);
		for (const listener of listeners) listener();
		return true;
	}

	function forget(clipId: string) {
		waiting.delete(clipId);
		attempt((store) => store.removeItem(prefix + clipId));
	}

	/** One request at a time, the oldest first. */
	async function pump() {
		if (busy) return;
		busy = true;
		while (running && !paused) {
			const clipId = waiting.values().next().value;
			if (clipId === undefined) break;
			const result = await send(clipId);
			// A clip that is gone has nothing left to record.
			if (result.ok || result.status === 404) forget(clipId);
			else {
				paused = true;
				if (result.status === 401 || result.status === 403) onRefused(result.status);
			}
		}
		busy = false;
	}

	/** Tries the waiting views again. */
	function resume() {
		paused = false;
		void pump();
	}

	return {
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		/** The IDs of the watched clips. The same object until something changes. */
		snapshot: () => watched,
		/** A clip played on screen. May be called for one clip any number of times. */
		see(clipId: string) {
			if (!add([clipId])) return;
			waiting.add(clipId);
			attempt((store) => store.setItem(prefix + clipId, "1"));
			resume();
		},
		/** The watched clips as the server has them. */
		list(watchedIds: string[]) {
			add(watchedIds);
		},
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

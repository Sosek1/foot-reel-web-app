// Which of one account's clips are removed, and how a change gets to the server. Nothing changes
// before the server confirms it. It knows neither React nor the network.
import type { ApiResult } from "./api.ts";

export type SetRemoved = "done" | "offline" | "failed" | "gone";

/** Why a removal or an undo did not happen. */
export type RemovalFailure = { clipId: string; undo: boolean; kind: "offline" | "failed" };

export function failureText({ undo, kind }: RemovalFailure) {
	if (kind === "offline") return "Brak internetu. Spróbuj ponownie.";
	return undo
		? "Nie udało się cofnąć. Spróbuj ponownie."
		: "Nie udało się usunąć klipu. Spróbuj ponownie.";
}

export function createClipRemovals({
	ticket,
	send,
	onRefused,
}: {
	/** The marks' own count: it tells whether a list was asked for before or after a change. */
	ticket: () => number;
	send: (clipId: string, removed: boolean) => Promise<ApiResult<unknown>>;
	onRefused: (status: 401 | 403) => void;
}) {
	/** The server's removed clips, and when they were asked for. */
	let listed: readonly string[] = [];
	let listedAt = 0;
	/** Confirmed changes that the newest list may not know of yet. */
	const confirmed = new Map<string, { removed: boolean; at: number }>();
	/** Changes whose answer has not come. */
	const pending = new Map<string, Promise<SetRemoved>>();
	const listeners = new Set<() => void>();
	let snapshot: ReadonlySet<string> = new Set();

	function changed() {
		const next = new Set(listed);
		for (const [clipId, { removed }] of confirmed) {
			if (removed) next.add(clipId);
			else next.delete(clipId);
		}
		if (next.size === snapshot.size && [...next].every((id) => snapshot.has(id))) return;
		snapshot = next;
		for (const listener of listeners) listener();
	}

	async function change(clipId: string, removed: boolean): Promise<SetRemoved> {
		const result = await send(clipId, removed);
		if (result.ok) {
			confirmed.set(clipId, { removed, at: ticket() });
			changed();
			return "done";
		}
		if (result.status === 404) return "gone";
		if (result.status === 401 || result.status === 403) onRefused(result.status);
		return result.status === 0 ? "offline" : "failed";
	}

	return {
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		/** The IDs of the removed clips. The same object until something changes. */
		snapshot: () => snapshot,
		list(removedIds: readonly string[], asked: number) {
			if (asked < listedAt) return;
			listed = removedIds;
			listedAt = asked;
			for (const [clipId, { at }] of confirmed) if (at < asked) confirmed.delete(clipId);
			changed();
		},
		/** A second call while an answer is on the way sends nothing and gets that answer. */
		set(clipId: string, removed: boolean): Promise<SetRemoved> {
			let answer = pending.get(clipId);
			if (!answer) {
				answer = change(clipId, removed).finally(() => pending.delete(clipId));
				pending.set(clipId, answer);
			}
			return answer;
		},
	};
}

export type ClipRemovals = ReturnType<typeof createClipRemovals>;

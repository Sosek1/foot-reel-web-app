// The notes on one account's clips: what is shown, and how a change gets to the server. Nothing is
// shown before the server confirms it. It knows neither React nor the network.
import type { ApiResult } from "./api.ts";

export type SaveNote = "saved" | "offline" | "failed" | "gone";

export function createClipNotes({
	ticket,
	send,
	onRefused,
}: {
	/** The marks' own count: it tells whether a list was asked for before or after a save. */
	ticket: () => number;
	send: (clipId: string, note: string) => Promise<ApiResult<unknown>>;
	onRefused: (status: 401 | 403) => void;
}) {
	/** The server's notes, and when they were asked for. */
	let listed: ReadonlyMap<string, string> = new Map();
	let listedAt = 0;
	/** Confirmed saves that the newest list may not know of yet. */
	const confirmed = new Map<string, { note: string; at: number }>();
	const listeners = new Set<() => void>();
	let snapshot: ReadonlyMap<string, string> | null = null;

	function changed() {
		snapshot = null;
		for (const listener of listeners) listener();
	}

	return {
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		/** Clip ID to note, without empty ones. The same object until something changes. */
		snapshot(): ReadonlyMap<string, string> {
			if (!snapshot) {
				const notes = new Map(listed);
				for (const [clipId, { note }] of confirmed) {
					if (note) notes.set(clipId, note);
					else notes.delete(clipId);
				}
				snapshot = notes;
			}
			return snapshot;
		},
		list(clips: readonly { id: string; note: string }[], asked: number) {
			if (asked < listedAt) return;
			listed = new Map(clips.filter(({ note }) => note).map(({ id, note }) => [id, note]));
			listedAt = asked;
			for (const [clipId, { at }] of confirmed) if (at < asked) confirmed.delete(clipId);
			changed();
		},
		/** An empty text removes the note. */
		async save(clipId: string, text: string): Promise<SaveNote> {
			const note = text.trim();
			const result = await send(clipId, note);
			if (result.ok) {
				confirmed.set(clipId, { note, at: ticket() });
				changed();
				return "saved";
			}
			if (result.status === 404) return "gone";
			if (result.status === 401 || result.status === 403) onRefused(result.status);
			return result.status === 0 ? "offline" : "failed";
		},
	};
}

export type ClipNotes = ReturnType<typeof createClipNotes>;

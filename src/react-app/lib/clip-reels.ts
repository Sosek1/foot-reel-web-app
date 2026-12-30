// Which sent reels hold each clip, from what the list of clips says and the orders known since.
import { sentDay } from "./notes";

export type ClipReel = { id: string; createdAt: string };

type Listed = { id: string; inReel: boolean; reels?: ClipReel[] };
type Sent = ClipReel & { clipIds: string[] };

/**
 * Clip ID to its reels, newest first, each order once. A clip that is only known to be used, from an
 * answer without reels, has an empty list.
 */
export function clipReels(known: Listed[], orders: readonly Sent[]): Map<string, ClipReel[]> {
	const found = new Map<string, Map<string, ClipReel>>();
	const of = (clipId: string) => {
		const reels = found.get(clipId) ?? new Map<string, ClipReel>();
		found.set(clipId, reels);
		return reels;
	};
	for (const clip of known) {
		if (!clip.inReel) continue;
		const reels = of(clip.id);
		for (const reel of clip.reels ?? []) reels.set(reel.id, reel);
	}
	for (const { id, createdAt, clipIds } of orders) {
		for (const clipId of clipIds) of(clipId).set(id, { id, createdAt });
	}
	return new Map(
		[...found].map(([clipId, reels]) => [
			clipId,
			[...reels.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
		]),
	);
}

export function usedText(reels: ClipReel[]) {
	if (reels.length === 0) return "W rolce";
	// Polish has the same form for every number from 2 up after "W".
	return reels.length === 1 ? `W rolce z ${sentDay(reels[0]!.createdAt)}` : `W ${reels.length} rolkach`;
}

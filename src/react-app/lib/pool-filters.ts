// What the team's grid of a footballer's clips shows under each filter, and what it says.
import type { PoolClip } from "./api.ts";
import { library, type LibraryFilter } from "./library.ts";

const EMPTY: Record<LibraryFilter, string> = {
	all: "Ten piłkarz nie ma jeszcze klipów.",
	new: "Wszystkie klipy są już obejrzane.",
	saved: "Piłkarz nie ma zapisanych klipów.",
	inReel: "Żaden klip nie trafił jeszcze do rolki.",
};

/**
 * The grid under the chosen filter. New, saved and in reels hold what the footballer's own filters
 * of those names hold, so no removed clip. When every clip is removed, or there is none, there are no
 * buttons and all are shown, whatever was chosen before.
 */
export function poolView(pool: PoolClip[], chosen: LibraryFilter) {
	const kept = pool.filter(({ removedAt }) => removedAt === null);
	const ids = (of: "watched" | "marked" | "inReel") =>
		new Set(kept.filter((clip) => clip[of]).map(({ id }) => id));
	const filtered = library(kept, {
		watched: ids("watched"),
		saved: ids("marked"),
		inReel: ids("inReel"),
	});
	const buttons = kept.length > 0;
	const filter = buttons ? chosen : "all";
	const clips = filter === "all" ? pool : filtered[filter];
	return { buttons, filter, clips, empty: clips.length === 0 ? EMPTY[filter] : null };
}

export function tileName({ name, marked, inReel, note, removedAt }: PoolClip) {
	return [
		`Podgląd: ${name}`,
		marked && "zapisany",
		inReel && "w rolce",
		note && "z notatką",
		removedAt && "usunięty przez piłkarza",
	]
		.filter(Boolean)
		.join(", ");
}

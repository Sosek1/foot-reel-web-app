// Each answer signs its links anew, so the same picture comes back under another address and would
// be downloaded again. A link that is still young stays in place of the newer one.
import type { AdminOrder, FootballerOrder, PoolClip } from "./api.ts";

/** Links last an hour. A kept one must still work for pictures scrolled to later. */
const KEEP_MS = 30 * 60 * 1000;

const SIGNED = /^([^?]+)\?.*\bX-Amz-Date=(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z/;

/** What a link leads to, and when it was signed; null for an address that is not a signed link. */
function parse(link: string) {
	const found = SIGNED.exec(link);
	if (!found) return null;
	const [year, month, day, hour, minute, second] = found.slice(2).map(Number);
	return { file: found[1]!, at: Date.UTC(year!, month! - 1, day, hour, minute, second) };
}

/** Gives for a new link the old one to the same file, unless that is too old. */
function keeper(old: readonly string[]) {
	const known = new Map<string, { link: string; at: number }>();
	for (const link of old) {
		const parsed = parse(link);
		if (parsed) known.set(parsed.file, { link, at: parsed.at });
	}
	return (link: string) => {
		const parsed = parse(link);
		const kept = parsed && known.get(parsed.file);
		return kept && parsed.at - kept.at < KEEP_MS ? kept.link : link;
	};
}

type Orders = { orders: FootballerOrder[] };

export function keepOrderLinks(old: Orders, next: Orders): Orders {
	const keep = keeper(
		old.orders.flatMap(({ pictures, reel }) => (reel ? [...pictures, reel.picture] : pictures)),
	);
	return {
		orders: next.orders.map((order) => ({
			...order,
			pictures: order.pictures.map(keep),
			reel: order.reel && { ...order.reel, picture: keep(order.reel.picture) },
		})),
	};
}

type Clips = { clips: PoolClip[] };

export function keepClipLinks(old: Clips, next: Clips): Clips {
	const keep = keeper(old.clips.map(({ picture }) => picture));
	return { clips: next.clips.map((clip) => ({ ...clip, picture: keep(clip.picture) })) };
}

export function keepAdminOrderLinks(old: AdminOrder, next: AdminOrder): AdminOrder {
	const keep = keeper(
		[...old.clips.map(({ picture }) => picture), old.reel?.picture].filter(
			(picture): picture is string => Boolean(picture),
		),
	);
	return {
		...next,
		clips: next.clips.map((clip) => ({ ...clip, picture: clip.picture && keep(clip.picture) })),
		reel: next.reel && { ...next.reel, picture: keep(next.reel.picture) },
	};
}

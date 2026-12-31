// The administrator's list of footballers, with what each of them has. A wrong count would mislead,
// so any source that cannot be read fails the whole list.
import { createClipsTable } from "../clips/table.ts";
import { createOrdersTable } from "../orders/table.ts";
import { createReelsTable } from "../reels/table.ts";
import { listFootballers, type Footballer } from "./footballers.ts";

export type ListError = "auth_unavailable" | "storage_unavailable";

/** Orders without a reel, orders with one, and clips the footballer has not removed. */
type Counts = { waiting: number; reels: number; clips: number };

export type FootballerList = {
	footballers: (Footballer & Counts)[];
	/** Owners of orders who are not footballers any more, so that no order is out of reach. */
	unknown: ({ id: string } & Counts)[];
};

/**
 * Long lists are read page by page, and a row added in between moves another one to the next page,
 * where it comes a second time.
 */
const once = <Row extends { id: string }>(rows: Row[]) =>
	new Map(rows.map((row) => [row.id, row])).values();

export async function listCountedFootballers(env: Env): Promise<FootballerList | ListError> {
	const [accounts, orders, reels, clips] = await Promise.all([
		listFootballers(env),
		createOrdersTable(env).listOwners(),
		createReelsTable(env).listAll(),
		createClipsTable(env).listKeptOwners(),
	]);
	if (typeof accounts === "string") return "auth_unavailable";
	if (typeof orders === "string") return orders;
	if (typeof reels === "string") return reels;
	if (typeof clips === "string") return clips;

	const counted = new Map<string, Counts>();
	const countsOf = (id: string) => {
		let counts = counted.get(id);
		if (!counts) counted.set(id, (counts = { waiting: 0, reels: 0, clips: 0 }));
		return counts;
	};
	const done = new Set(reels.map((reel) => reel.order_id));
	for (const order of once(orders)) {
		countsOf(order.footballer_id)[done.has(order.id) ? "reels" : "waiting"]++;
	}
	const owners = [...counted.keys()];
	for (const clip of once(clips)) countsOf(clip.footballer_id).clips++;

	const known = new Set(accounts.map(({ id }) => id));
	return {
		footballers: accounts.map((account) => ({ ...account, ...countsOf(account.id) })),
		unknown: owners
			.filter((id) => !known.has(id))
			.sort()
			.map((id) => ({ id, ...countsOf(id) })),
	};
}

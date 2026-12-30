// What an administrator sees of the orders: each joined with its footballer's name, its clips'
// names and their pictures. A partial answer would mislead, so any source that cannot be read
// fails the whole of it.
import { listFootballers } from "../accounts/footballers.ts";
import { UUID } from "../clips/clips.ts";
import { createStorage, pictureKey, reelPictureKey, type StorageError } from "../clips/storage.ts";
import { createClipsTable, createNotesTable } from "../clips/table.ts";
import { toReel, type Reel } from "../reels/reels.ts";
import { createReelsTable } from "../reels/table.ts";
import { createOrdersTable, type StoredOrderRow } from "./table.ts";

export type AdminOrderError = "not_found" | "auth_unavailable" | StorageError;

/** The name is null when the account is no longer a footballer's. */
type Sender = { id: string; name: string | null };

export type AdminOrderSummary = {
	id: string;
	footballer: Sender;
	clipCount: number;
	createdAt: string;
	/** A link to the first clip's picture, which may not be there. */
	picture: string;
	/** Whether the order has a reel: without one it still waits. */
	hasReel: boolean;
};

/** Name and picture are null for a clip that is no longer in the pool, which has no note either. */
export type AdminOrderClip = {
	id: string;
	name: string | null;
	picture: string | null;
	/** The footballer's note on the clip as it is now, empty when there is none. */
	note: string;
	/** When the note was last written, only if that was after the order was sent. */
	noteChangedAt: string | null;
};

export type AdminOrder = {
	id: string;
	footballer: Sender;
	createdAt: string;
	notes: string;
	clips: AdminOrderClip[];
	/** The picture may not be there. */
	reel: (Reel & { picture: string }) | null;
};

/** Who sent an order, by the ID stored with it. */
async function senders(env: Env): Promise<((id: string) => Sender) | "auth_unavailable"> {
	const footballers = await listFootballers(env);
	if (typeof footballers === "string") return "auth_unavailable";
	const names = new Map(footballers.map(({ id, name }) => [id, name]));
	return (id) => ({ id, name: names.get(id) ?? null });
}

export async function listAdminOrders(env: Env): Promise<AdminOrderSummary[] | AdminOrderError> {
	const [rows, sender, reels] = await Promise.all([
		createOrdersTable(env).listAll(),
		senders(env),
		createReelsTable(env).listAll(),
	]);
	if (typeof rows === "string") return rows;
	if (typeof sender === "string") return sender;
	if (typeof reels === "string") return reels;
	const done = new Set(reels.map((reel) => reel.order_id));
	const storage = createStorage(env);
	const orders = await Promise.all(
		rows.map(async (row: StoredOrderRow) => {
			// The database refuses an order without clips.
			const picture = await storage.signGet(pictureKey(row.footballer_id, row.clip_ids[0]!));
			if (picture === "storage_unavailable") return null;
			return {
				id: row.id,
				footballer: sender(row.footballer_id),
				clipCount: row.clip_ids.length,
				createdAt: row.created_at,
				picture,
				hasReel: done.has(row.id),
			};
		}),
	);
	return orders.every((order) => order !== null) ? orders : "storage_unavailable";
}

export async function adminOrder(env: Env, orderId: string): Promise<AdminOrder | AdminOrderError> {
	if (!UUID.test(orderId)) return "not_found";
	const row = await createOrdersTable(env).find(orderId.toLowerCase());
	if (typeof row === "string") return row;
	if (!row) return "not_found";
	const [pool, sender, reels, notes] = await Promise.all([
		createClipsTable(env).list(row.footballer_id),
		senders(env),
		createReelsTable(env).listOrder(row.footballer_id, row.id),
		createNotesTable(env).list(row.footballer_id),
	]);
	if (typeof pool === "string") return pool;
	if (typeof sender === "string") return sender;
	if (typeof reels === "string") return reels;
	if (typeof notes === "string") return notes;
	const noted = new Map(notes.map((note) => [note.clip_id, note]));
	const sentAt = Date.parse(row.created_at);
	const noteOf = (clipId: string) => {
		const stored = noted.get(clipId);
		const changed = stored !== undefined && Date.parse(stored.updated_at) > sentAt;
		return { note: stored?.note ?? "", noteChangedAt: changed ? stored.updated_at : null };
	};
	const names = new Map(pool.map((clip) => [clip.id, clip.original_name]));
	const storage = createStorage(env);
	const clips = await Promise.all(
		row.clip_ids.map(async (id) => {
			const name = names.get(id);
			if (name === undefined) {
				return { id, name: null, picture: null, note: "", noteChangedAt: null };
			}
			const picture = await storage.signGet(pictureKey(row.footballer_id, id));
			return picture === "storage_unavailable" ? null : { id, name, picture, ...noteOf(id) };
		}),
	);
	if (!clips.every((clip) => clip !== null)) return "storage_unavailable";
	let reel: AdminOrder["reel"] = null;
	if (reels[0]) {
		const key = reelPictureKey(row.footballer_id, row.id, reels[0].id);
		const picture = await storage.signGet(key);
		if (picture === "storage_unavailable") return picture;
		reel = { ...toReel(reels[0]), picture };
	}
	return {
		id: row.id,
		footballer: sender(row.footballer_id),
		createdAt: row.created_at,
		notes: row.notes,
		clips,
		reel,
	};
}

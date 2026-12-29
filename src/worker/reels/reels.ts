// The rules of a finished reel. It belongs to an order, and whose it is comes from the stored order,
// never from the request. A row is written only once its file is in the bucket. An order's reel is
// the newest one: a replacement goes in first, and the older ones are cleaned up after it.
import { UUID, validName, validSize } from "../clips/clips.ts";
import {
	CLIP_TYPE,
	createStorage,
	PICTURE_TYPE,
	reelKey,
	reelPictureKey,
	type StorageError,
} from "../clips/storage.ts";
import { createOrdersTable, type StoredOrderRow } from "../orders/table.ts";
import { createReelsTable, type StoredReelRow } from "./table.ts";

export type ReelError =
	| "invalid_input"
	| "not_found"
	| "not_uploaded"
	| "in_use"
	| "file_rejected"
	| StorageError;

export type Reel = { id: string; name: string; size: number; createdAt: string };

export const toReel = (row: StoredReelRow): Reel => ({
	id: row.id,
	name: row.original_name,
	size: row.size_bytes,
	createdAt: row.created_at,
});

async function findOrder(env: Env, orderId: string): Promise<StoredOrderRow | ReelError> {
	const order = await createOrdersTable(env).find(orderId);
	return order ?? "not_found";
}

/** Writes nothing: an upload that never happens leaves no trace. */
export async function prepareReel(
	env: Env,
	orderId: string,
	body: Record<string, unknown>,
): Promise<{ id: string; url: string; pictureUrl: string } | ReelError> {
	if (!validName(body.name) || !validSize(body.size)) return "invalid_input";
	const order = await findOrder(env, orderId);
	if (typeof order === "string") return order;
	const storage = createStorage(env);
	const id = crypto.randomUUID();
	const url = await storage.signPut(reelKey(order.footballer_id, order.id, id), CLIP_TYPE);
	if (url === "storage_unavailable") return url;
	const key = reelPictureKey(order.footballer_id, order.id, id);
	const pictureUrl = await storage.signPut(key, PICTURE_TYPE);
	return pictureUrl === "storage_unavailable" ? pictureUrl : { id, url, pictureUrl };
}

/** The file, then its picture. Either may be missing already. */
async function deleteFiles(env: Env, order: StoredOrderRow, reelId: string) {
	const storage = createStorage(env);
	const file = await storage.delete(reelKey(order.footballer_id, order.id, reelId));
	if (file !== "deleted") return file;
	return storage.delete(reelPictureKey(order.footballer_id, order.id, reelId));
}

/**
 * Deletes these rows of the order, given newest first, from the oldest one on: for each the files,
 * then the row. It stops at the first failure, so what is left is always newer than what is gone,
 * and an old reel cannot come back into view.
 */
async function deleteReels(
	env: Env,
	order: StoredOrderRow,
	rows: StoredReelRow[],
): Promise<"deleted" | StorageError> {
	const table = createReelsTable(env);
	for (const row of [...rows].reverse()) {
		const files = await deleteFiles(env, order, row.id);
		if (files !== "deleted") return files;
		const deleted = await table.delete(order.footballer_id, row.id);
		if (deleted !== "deleted") return deleted;
	}
	return "deleted";
}

/** Only the rows after this one in the table's order, never all the others. */
async function cleanUp(env: Env, order: StoredOrderRow, reelId: string) {
	const rows = await createReelsTable(env).listOrder(order.footballer_id, order.id);
	if (typeof rows === "string") return;
	const at = rows.findIndex((row) => row.id === reelId);
	if (at === -1) return;
	// The new reel is what the footballer sees either way, so a failure here changes no answer.
	if ((await deleteReels(env, order, rows.slice(at + 1))) !== "deleted") {
		console.error("Older reels were not cleaned up");
	}
}

/** Safe to repeat: the browser does so when an answer is lost. */
export async function confirmReel(
	env: Env,
	orderId: string,
	reelId: string,
	body: Record<string, unknown>,
): Promise<{ reel: Reel } | ReelError> {
	const { name } = body;
	if (!validName(name)) return "invalid_input";
	const order = await findOrder(env, orderId);
	if (typeof order === "string") return order;
	const table = createReelsTable(env);
	const storage = createStorage(env);
	const key = reelKey(order.footballer_id, order.id, reelId);

	/** The row that is there, as this order may hear of it, after its older ones are gone. */
	async function confirmed(row: StoredReelRow, order: StoredOrderRow) {
		if (row.order_id !== order.id) return "not_found" as const;
		await cleanUp(env, order, row.id);
		return { reel: toReel(row) };
	}

	// First the row: a confirmed reel's file must never be judged again, let alone deleted.
	const before = await table.find(reelId);
	if (typeof before === "string") return before;
	if (before) return confirmed(before, order);

	const object = await storage.head(key);
	if (object === null) return "not_uploaded";
	if (object === "storage_unavailable") return object;
	// The size comes from the bucket, never from the browser.
	if (!validSize(object.size)) {
		const deleted = await deleteFiles(env, order, reelId);
		return deleted === "deleted" ? "file_rejected" : deleted;
	}

	const inserted = await table.insert({
		id: reelId,
		footballer_id: order.footballer_id,
		order_id: order.id,
		original_name: name,
		size_bytes: object.size,
	});
	if (inserted === "unknown_order") return "not_found";
	if (inserted === "storage_unavailable") return inserted;

	if (inserted === "inserted") {
		// The file may have been taken back meanwhile. Nothing older is touched until that is known.
		const still = await storage.head(key);
		if (still === "storage_unavailable") return still;
		if (still === null) {
			const deleted = await table.delete(order.footballer_id, reelId);
			return deleted === "deleted" ? "not_uploaded" : deleted;
		}
	}
	const row = await table.find(reelId);
	if (typeof row === "string") return row;
	return row ? confirmed(row, order) : "storage_unavailable";
}

/**
 * Takes back a file that was uploaded but not sent to the footballer. The browser asks for this also
 * when the answer to its confirmation was lost, so a confirmed reel is left alone.
 */
export async function discardReel(
	env: Env,
	orderId: string,
	reelId: string,
): Promise<"deleted" | ReelError> {
	const order = await findOrder(env, orderId);
	if (typeof order === "string") return order;
	const table = createReelsTable(env);
	const row = await table.find(reelId);
	if (typeof row === "string") return row;
	if (row) return row.order_id === order.id ? "in_use" : "not_found";
	const removed = await deleteFiles(env, order, reelId);
	// A late confirmation may have added the row meanwhile, and its file is gone.
	return removed === "deleted" ? table.delete(order.footballer_id, reelId) : removed;
}

/** Takes the reel away, and every older one of its order. A newer one stays. */
export async function removeReel(
	env: Env,
	orderId: string,
	reelId: string,
): Promise<"deleted" | ReelError> {
	const order = await findOrder(env, orderId);
	if (typeof order === "string") return order;
	const rows = await createReelsTable(env).listOrder(order.footballer_id, order.id);
	if (typeof rows === "string") return rows;
	const at = rows.findIndex((row) => row.id === reelId);
	return at === -1 ? "deleted" : deleteReels(env, order, rows.slice(at));
}

async function watch(env: Env, footballerId: string, orderId: string, reelId: string) {
	const url = await createStorage(env).signGet(reelKey(footballerId, orderId, reelId));
	return url === "storage_unavailable" ? url : { url: url.toString() };
}

/** For an administrator: the reel named, if it is this order's. */
export async function reelLink(
	env: Env,
	orderId: string,
	reelId: string,
): Promise<{ url: string } | ReelError> {
	const order = await findOrder(env, orderId);
	if (typeof order === "string") return order;
	const row = await createReelsTable(env).find(reelId);
	if (typeof row === "string") return row;
	if (!row || row.order_id !== order.id) return "not_found";
	return watch(env, order.footballer_id, order.id, row.id);
}

/**
 * The newest reel of the footballer's own order, found by the session's footballer and the order
 * together. Every other case gives the same answer.
 */
async function findOwnReel(
	env: Env,
	footballerId: string,
	orderId: string,
): Promise<{ order: StoredOrderRow; reel: StoredReelRow } | "not_found" | StorageError> {
	if (!UUID.test(orderId)) return "not_found";
	const id = orderId.toLowerCase();
	const order = await createOrdersTable(env).find(id);
	if (typeof order === "string") return order;
	if (!order || order.footballer_id !== footballerId) return "not_found";
	const rows = await createReelsTable(env).listOrder(footballerId, id);
	if (typeof rows === "string") return rows;
	return rows[0] ? { order, reel: rows[0] } : "not_found";
}

export async function ownReelLink(
	env: Env,
	footballerId: string,
	orderId: string,
): Promise<{ url: string } | "not_found" | StorageError> {
	const own = await findOwnReel(env, footballerId, orderId);
	if (typeof own === "string") return own;
	return watch(env, footballerId, own.order.id, own.reel.id);
}

const DAY_IN_POLAND = new Intl.DateTimeFormat("en", {
	timeZone: "Europe/Warsaw",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});

/** YYYY-MM-DD, put together here: how a language orders and separates the parts may change. */
function dayInPoland(time: string) {
	const parts = DAY_IN_POLAND.formatToParts(new Date(time));
	const part = (type: string) => parts.find((one) => one.type === type)?.value;
	return `${part("year")}-${part("month")}-${part("day")}`;
}

/**
 * A link that saves the footballer's own reel. The name is made from the order's day, never from
 * the uploaded one, which is the administrator's and may hold another person's name.
 */
export async function ownReelDownload(
	env: Env,
	footballerId: string,
	orderId: string,
): Promise<{ id: string; url: string; name: string; size: number } | "not_found" | StorageError> {
	const own = await findOwnReel(env, footballerId, orderId);
	if (typeof own === "string") return own;
	const { order, reel } = own;
	const storage = createStorage(env);
	const key = reelKey(footballerId, order.id, reel.id);
	// Following a link to nothing would take the page to the bucket's error.
	const object = await storage.head(key);
	if (object === null) return "not_found";
	if (object === "storage_unavailable") return object;
	const name = `rolka-${dayInPoland(order.created_at)}.mp4`;
	const url = await storage.signDownload(key, name, name);
	if (url === "storage_unavailable") return url;
	return { id: reel.id, url, name, size: reel.size_bytes };
}

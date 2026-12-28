// The rules of an order: one row with its own list of clips, stored once under an ID made on the
// phone and never changed. The first content that reached the server under an ID is the order.
import { UUID } from "../clips/clips.ts";
import { createClipsTable } from "../clips/table.ts";
import { createOrdersTable, type StoredOrderRow } from "./table.ts";

const MAX_NOTES = 1000;

export type OrderError = "invalid_input" | "clips_gone" | "id_taken" | "storage_unavailable";

export type Order = { id: string; clipIds: string[]; notes: string; createdAt: string };

const toOrder = (row: StoredOrderRow): Order => ({
	id: row.id,
	clipIds: row.clip_ids,
	notes: row.notes,
	createdAt: row.created_at,
});

function validContent(body: Record<string, unknown>) {
	const { clipIds, notes } = body;
	if (!Array.isArray(clipIds) || clipIds.length === 0 || typeof notes !== "string") return null;
	if (!clipIds.every((id): id is string => typeof id === "string" && UUID.test(id))) return null;
	const ids = clipIds.map((id) => id.toLowerCase());
	const trimmed = notes.trim();
	if (new Set(ids).size !== ids.length || trimmed.length > MAX_NOTES) return null;
	return { clipIds: ids, notes: trimmed };
}

export async function listOrders(env: Env, footballerId: string): Promise<Order[] | OrderError> {
	const rows = await createOrdersTable(env).list(footballerId);
	return typeof rows === "string" ? rows : rows.map(toOrder);
}

/** Safe to repeat: the phone does so when an answer is lost. */
export async function placeOrder(
	env: Env,
	footballerId: string,
	orderId: string,
	body: Record<string, unknown>,
): Promise<{ order: Order } | OrderError> {
	const content = validContent(body);
	if (!content || !UUID.test(orderId)) return "invalid_input";
	const id = orderId.toLowerCase();
	const orders = createOrdersTable(env);

	/** What is stored under the ID, if anything, as this footballer may hear of it. */
	async function stored(): Promise<{ order: Order } | OrderError | null> {
		const row = await orders.find(id);
		if (typeof row === "string" || !row) return row;
		return row.footballer_id === footballerId ? { order: toOrder(row) } : "id_taken";
	}

	// First the order: a repeat is answered even when its clips are no longer all there.
	const before = await stored();
	if (before) return before;

	const pool = await createClipsTable(env).list(footballerId);
	if (typeof pool === "string") return pool;
	const own = new Set(pool.map((clip) => clip.id));
	if (!content.clipIds.every((clipId) => own.has(clipId))) return "clips_gone";

	const inserted = await orders.insert({
		id,
		footballer_id: footballerId,
		clip_ids: content.clipIds,
		notes: content.notes,
	});
	// An account removed while its footballer was still logged in: not something to tell them.
	if (inserted === "storage_unavailable" || inserted === "unknown_footballer") {
		return "storage_unavailable";
	}
	// Read again: for the time it was stored, or for what overtook this request.
	return (await stored()) ?? "storage_unavailable";
}

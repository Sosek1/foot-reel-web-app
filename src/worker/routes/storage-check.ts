// Proves to the deploy that the keys, the bucket and the tables are right. Returns no data.
import { Hono } from "hono";
import { requireUser } from "../auth/guard.ts";
import { TIMED_OUT, withTimeout } from "../auth/timeout.ts";
import { attachment, CLIP_TYPE, createStorage } from "../clips/storage.ts";
import {
	createClipsTable,
	createMarksTable,
	createNotesTable,
	createViewsTable,
} from "../clips/table.ts";
import { createOrdersTable } from "../orders/table.ts";
import { createReelsTable } from "../reels/table.ts";

const TIME_LIMIT_MS = 10_000;

/** Holds what is hardest to carry in a header. */
const CHECK_NAME = 'sprawdzenie "łąka" (żółć): 1.mp4';

type Failed =
	| "r2_keys"
	| "r2_bucket"
	| "r2_download"
	| "clips_table"
	| "clips_removal"
	| "marks_table"
	| "views_table"
	| "notes_table"
	| "orders_table"
	| "reels_table";

/** Sends a few bytes through a signed link, as the browser does. */
async function sends(url: string) {
	try {
		const response = await withTimeout(
			fetch(url, { method: "PUT", headers: { "content-type": CLIP_TYPE }, body: "check" }),
			TIME_LIMIT_MS,
		);
		if (response !== TIMED_OUT && response.ok) return true;
		console.error("R2 failed: check put", response === TIMED_OUT ? "timeout" : response.status);
	} catch (error) {
		console.error("R2 failed: check put", (error as Error).name);
	}
	return false;
}

/** A download link must be taken, and the bucket must name the file as the link asks. */
async function downloads(url: string) {
	try {
		const response = await withTimeout(fetch(url), TIME_LIMIT_MS);
		if (response === TIMED_OUT) {
			console.error("R2 failed: check download", "timeout");
			return false;
		}
		await response.body?.cancel();
		// A refused link is a fault in our signing. A header that is not there is the bucket's.
		if (response.status !== 200) {
			console.error("R2 failed: check download", response.status);
			return false;
		}
		const header = response.headers.get("content-disposition");
		if (header === attachment(CHECK_NAME)) return true;
		console.error("R2 failed: check download", header === null ? "no header" : "other header");
	} catch (error) {
		console.error("R2 failed: check download", (error as Error).name);
	}
	return false;
}

/** The object must go in with the keys and be found through the binding, so both name one bucket. */
async function checkBucket(env: Env): Promise<Failed | null> {
	const storage = createStorage(env);
	const key = `checks/${crypto.randomUUID()}.mp4`;
	let failed: Failed | null = null;
	const url = await storage.signPut(key, CLIP_TYPE);
	if (url === "storage_unavailable" || !(await sends(url.toString()))) {
		failed = "r2_keys";
	} else {
		const found = await storage.head(key);
		if (found === null || found === "storage_unavailable") {
			failed = "r2_bucket";
		} else {
			const link = await storage.signDownload(key, CHECK_NAME);
			if (link === "storage_unavailable" || !(await downloads(link))) failed = "r2_download";
		}
	}
	// Also after a failure: an upload that seemed to fail may still have arrived.
	const deleted = await storage.delete(key);
	return failed ?? (deleted === "deleted" ? null : "r2_bucket");
}

/** Writing is proved without storing anything: the footballer does not exist. */
async function checkTable(env: Env): Promise<Failed | null> {
	const table = createClipsTable(env);
	const ok =
		(await table.probe()) === "ok" &&
		(await table.insert({
			id: crypto.randomUUID(),
			footballer_id: crypto.randomUUID(),
			original_name: "check.mp4",
			size_bytes: 1,
			sha256: "0".repeat(64),
			batch_id: crypto.randomUUID(),
		})) === "unknown_footballer" &&
		(await table.delete(crypto.randomUUID(), crypto.randomUUID())) === "deleted";
	return ok ? null : "clips_table";
}

/**
 * The date of removal must be writable, and nothing else of a clip, also with the Worker's own key.
 * The clip does not exist, so nothing changes.
 */
async function checkRemoval(env: Env): Promise<Failed | null> {
	const table = createClipsTable(env);
	const ok =
		(await table.setRemoved(crypto.randomUUID(), crypto.randomUUID(), true)) === "not_found" &&
		(await table.tryRename(crypto.randomUUID())) === "refused";
	return ok ? null : "clips_removal";
}

/** The same way, and a delete of a mark that is not there must be allowed. */
async function checkMarks(env: Env): Promise<Failed | null> {
	const marks = createMarksTable(env);
	const ok =
		(await marks.probe()) === "ok" &&
		(await marks.insert(crypto.randomUUID(), crypto.randomUUID())) === "not_found" &&
		(await marks.delete(crypto.randomUUID(), crypto.randomUUID())) === "deleted";
	return ok ? null : "marks_table";
}

/** A view of a clip that does not exist must be refused, so nothing is stored. */
async function checkViews(env: Env): Promise<Failed | null> {
	const views = createViewsTable(env);
	const ok =
		(await views.probe()) === "ok" &&
		(await views.insert(crypto.randomUUID(), crypto.randomUUID())) === "not_found";
	return ok ? null : "views_table";
}

/** A note on a clip that does not exist must be refused, and a delete of nothing is allowed. */
async function checkNotes(env: Env): Promise<Failed | null> {
	const notes = createNotesTable(env);
	const ok =
		(await notes.probe()) === "ok" &&
		(await notes.put(crypto.randomUUID(), crypto.randomUUID(), "check")) === "not_found" &&
		(await notes.delete(crypto.randomUUID(), crypto.randomUUID())) === "deleted";
	return ok ? null : "notes_table";
}

/** An order must be impossible to change, also with the Worker's own key. */
async function checkOrders(env: Env): Promise<Failed | null> {
	const orders = createOrdersTable(env);
	const ok =
		(await orders.probe()) === "ok" &&
		// A footballer that does not exist: refused by the foreign key, so nothing is stored.
		(await orders.insert({
			id: crypto.randomUUID(),
			footballer_id: crypto.randomUUID(),
			clip_ids: [crypto.randomUUID()],
			notes: "",
		})) === "unknown_footballer" &&
		(await orders.tryUpdate(crypto.randomUUID())) === "refused";
	return ok ? null : "orders_table";
}

/** For an order that does not exist, so nothing is stored, and a delete of nothing is allowed. */
async function checkReels(env: Env): Promise<Failed | null> {
	const reels = createReelsTable(env);
	const ok =
		(await reels.probe()) === "ok" &&
		(await reels.insert({
			id: crypto.randomUUID(),
			footballer_id: crypto.randomUUID(),
			order_id: crypto.randomUUID(),
			original_name: "check.mp4",
			size_bytes: 1,
		})) === "unknown_order" &&
		(await reels.delete(crypto.randomUUID(), crypto.randomUUID())) === "deleted";
	return ok ? null : "reels_table";
}

/** Open to any role, because the smoke test logs in as a footballer. */
export const storageCheckRoutes = new Hono<{ Bindings: Env }>().post(
	"/",
	requireUser(),
	async (c) => {
		const failed =
			(await checkBucket(c.env)) ??
			(await checkTable(c.env)) ??
			(await checkRemoval(c.env)) ??
			(await checkMarks(c.env)) ??
			(await checkViews(c.env)) ??
			(await checkOrders(c.env)) ??
			(await checkReels(c.env)) ??
			(await checkNotes(c.env));
		if (failed) return c.json({ error: "storage_unavailable", failed }, 503);
		return c.json({ status: "ok" });
	},
);

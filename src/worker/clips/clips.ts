// The rules for a footballer's clips, on top of the bucket and the table. A row is written only
// once its file is in the bucket, so a broken upload never appears in the pool.
import { checkFootballer } from "../accounts/footballers.ts";
import {
	CLIP_TYPE,
	clipKey,
	createStorage,
	PICTURE_TYPE,
	pictureKey,
	type StorageError,
} from "./storage.ts";
import { createOrdersTable } from "../orders/table.ts";
import {
	createClipsTable,
	createMarksTable,
	createNotesTable,
	createViewsTable,
	type StoredClipRow,
} from "./table.ts";

/** The longest note on a clip, counted as JavaScript counts a string's length. */
const MAX_NOTE = 300;
/** 100 MiB, that size included. The limit of a clip and of a reel. */
export const MAX_SIZE = 100 * 1024 * 1024;
const MAX_NAME = 255;
const SHA256 = /^[0-9a-f]{64}$/;

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ClipError =
	| "invalid_input"
	| "not_found"
	| "duplicate"
	| "not_uploaded"
	| "ordered"
	| "in_pool"
	| "file_rejected"
	| "auth_unavailable"
	| StorageError;

export type Clip = {
	id: string;
	name: string;
	size: number;
	createdAt: string;
	/** When the footballer removed it, or null. */
	removedAt: string | null;
};

type NewClip = { name: string; sha256: string };

const toClip = (row: StoredClipRow): Clip => ({
	id: row.id,
	name: row.original_name,
	size: row.size_bytes,
	createdAt: row.created_at,
	removedAt: row.removed_at ?? null,
});

function validNewClip(body: Record<string, unknown>): NewClip | null {
	const { name, sha256 } = body;
	if (!validName(name) || typeof sha256 !== "string" || !SHA256.test(sha256)) return null;
	return { name, sha256 };
}

export const validName = (name: unknown): name is string =>
	typeof name === "string" && name.length <= MAX_NAME && name.toLowerCase().endsWith(".mp4");

export const validSize = (size: unknown): size is number =>
	typeof size === "number" && Number.isInteger(size) && size >= 1 && size <= MAX_SIZE;

/** A link for the file and one for its picture, or only the latter when the file is already here. */
export type PreparedUpload =
	| { id: string; url: string; pictureUrl: string }
	| { duplicate: true; pictureUrl: string };

/** Writes nothing: an upload that never happens leaves no trace. */
export async function prepareUpload(
	env: Env,
	footballerId: string,
	body: Record<string, unknown>,
): Promise<PreparedUpload | ClipError> {
	const input = validNewClip(body);
	if (!input || !validSize(body.size)) return "invalid_input";
	const footballer = await checkFootballer(env, footballerId);
	if (footballer !== true) return footballer === false ? "not_found" : footballer;
	const existing = await createClipsTable(env).findByHash(footballerId, input.sha256);
	if (typeof existing === "string") return existing;

	const storage = createStorage(env);
	const id = existing?.id ?? crypto.randomUUID();
	const pictureUrl = await storage.signPut(pictureKey(footballerId, id), PICTURE_TYPE);
	if (pictureUrl === "storage_unavailable") return pictureUrl;
	if (existing) return { duplicate: true, pictureUrl };
	const url = await storage.signPut(clipKey(footballerId, id), CLIP_TYPE);
	return url === "storage_unavailable" ? url : { id, url, pictureUrl };
}

/** The file, then its picture. Either may be missing already. */
async function deleteFiles(env: Env, footballerId: string, clipId: string) {
	const storage = createStorage(env);
	const file = await storage.delete(clipKey(footballerId, clipId));
	return file === "deleted" ? storage.delete(pictureKey(footballerId, clipId)) : file;
}

/** Safe to repeat: the browser does so when an answer is lost. */
export async function confirmUpload(
	env: Env,
	footballerId: string,
	clipId: string,
	body: Record<string, unknown>,
): Promise<{ clip: Clip } | ClipError> {
	const input = validNewClip(body);
	const { batchId } = body;
	if (!input || typeof batchId !== "string" || !UUID.test(batchId)) return "invalid_input";
	const table = createClipsTable(env);
	const storage = createStorage(env);
	const key = clipKey(footballerId, clipId);

	// First the row: a confirmed clip's file must never be judged again, let alone deleted.
	const confirmed = await table.findById(footballerId, clipId);
	if (typeof confirmed === "string") return confirmed;
	if (confirmed) return { clip: toClip(confirmed) };

	const object = await storage.head(key);
	if (object === null) return "not_uploaded";
	if (object === "storage_unavailable") return object;
	// The size comes from the bucket, never from the browser.
	if (!validSize(object.size)) {
		const deleted = await deleteFiles(env, footballerId, clipId);
		return deleted === "deleted" ? "file_rejected" : deleted;
	}

	const inserted = await table.insert({
		id: clipId,
		footballer_id: footballerId,
		original_name: input.name,
		size_bytes: object.size,
		sha256: input.sha256,
		batch_id: batchId,
	});
	if (inserted !== "inserted" && inserted !== "duplicate") return "storage_unavailable";

	const row = await table.findById(footballerId, clipId);
	if (typeof row === "string") return row;
	if (row) return { clip: toClip(row) };
	if (inserted === "inserted") return "storage_unavailable";
	// A real duplicate: the same content is already in the pool under another ID.
	const deleted = await deleteFiles(env, footballerId, clipId);
	return deleted === "deleted" ? "duplicate" : deleted;
}

/** Newest batch first, by its earliest clip; by name within a batch. */
export async function listClips(env: Env, footballerId: string): Promise<Clip[] | ClipError> {
	const rows = await createClipsTable(env).list(footballerId);
	if (typeof rows === "string") return rows;
	const started = new Map<string, number>();
	for (const { batch_id, created_at } of rows) {
		const at = Date.parse(created_at);
		started.set(batch_id, Math.min(at, started.get(batch_id) ?? at));
	}
	const names = new Intl.Collator("pl", { numeric: true });
	return rows
		.sort(
			(a, b) =>
				started.get(b.batch_id)! - started.get(a.batch_id)! ||
				a.batch_id.localeCompare(b.batch_id) ||
				names.compare(a.original_name, b.original_name),
		)
		.map(toClip);
}

/** What a footballer did with a clip. */
type ClipStates = {
	/** Saved by the footballer. */
	marked: boolean;
	/** In an order the footballer sent. */
	inReel: boolean;
	/** Played on the footballer's screen at least once. */
	watched: boolean;
	/** The footballer's note on the clip, empty when there is none. */
	note: string;
};

type Reel = { id: string; createdAt: string };

/**
 * A footballer's clips, those removed too, in the pool's order, each with what happened to it. Both
 * the team's list and the footballer's own are built on it, so they cannot disagree. Saves, orders,
 * views and notes that cannot be read fail it: a list that shows nothing saved would look like a loss.
 * Beside them, the orders that hold each clip.
 */
async function clipsWithStates(
	env: Env,
	footballerId: string,
): Promise<{ clips: (Clip & ClipStates)[]; reels: Map<string, Reel[]> } | ClipError> {
	const [clips, marks, orders, views, notes] = await Promise.all([
		listClips(env, footballerId),
		createMarksTable(env).list(footballerId),
		createOrdersTable(env).list(footballerId),
		createViewsTable(env).list(footballerId),
		createNotesTable(env).list(footballerId),
	]);
	if (typeof clips === "string") return clips;
	if (typeof marks === "string") return marks;
	if (typeof orders === "string") return orders;
	if (typeof views === "string") return views;
	if (typeof notes === "string") return notes;
	const noted = new Map(notes.map(({ clip_id, note }) => [clip_id, note]));
	const watched = new Set(views);
	const saved = new Set(marks);
	// The orders come newest first, so each clip's reels do too.
	const sent = new Map<string, Reel[]>();
	for (const order of orders) {
		for (const clipId of new Set(order.clip_ids)) {
			const reels = sent.get(clipId) ?? [];
			sent.set(clipId, [...reels, { id: order.id, createdAt: order.created_at }]);
		}
	}
	return {
		clips: clips.map((clip) => ({
			...clip,
			marked: saved.has(clip.id),
			inReel: sent.has(clip.id),
			watched: watched.has(clip.id),
			note: noted.get(clip.id) ?? "",
		})),
		reels: sent,
	};
}

/** A clip as an administrator's grid shows it. */
export type PoolClip = Clip & ClipStates & { picture: string };

/**
 * The pool with a signed link to each clip's picture, not checked for existence. As for the
 * footballer, one link that cannot be signed fails the whole answer.
 */
export async function poolClips(env: Env, footballerId: string): Promise<PoolClip[] | ClipError> {
	const stated = await clipsWithStates(env, footballerId);
	if (typeof stated === "string") return stated;
	const storage = createStorage(env);
	const signed = await Promise.all(
		stated.clips.map(async (clip) => {
			const picture = await storage.signGet(pictureKey(footballerId, clip.id));
			return picture === "storage_unavailable" ? null : { ...clip, picture };
		}),
	);
	return signed.every((clip) => clip !== null) ? signed : "storage_unavailable";
}

export type WatchableClip = ClipStates & {
	id: string;
	url: string;
	picture: string;
	/** The footballer's orders that hold the clip, newest first. */
	reels: Reel[];
};

/** The footballer's clips, those they removed kept apart. */
export type WatchableClips = { clips: WatchableClip[]; removed: WatchableClip[] };

/**
 * A footballer's whole pool and the clips they removed, each clip with its link, so that none has to be asked for during a
 * swipe. One link that cannot be signed fails the whole answer: a partial pool would look complete.
 * The link to a picture is signed without asking whether there is one.
 * Both lists are in the pool's order, so a restored clip comes back to its old place.
 */
export async function watchableClips(
	env: Env,
	footballerId: string,
): Promise<WatchableClips | ClipError> {
	const stated = await clipsWithStates(env, footballerId);
	if (typeof stated === "string") return stated;
	const storage = createStorage(env);
	const signed = await Promise.all(
		stated.clips.map(async ({ id, removedAt, marked, inReel, watched, note }) => {
			const reels = stated.reels.get(id) ?? [];
			const url = await storage.signGet(clipKey(footballerId, id));
			const picture = await storage.signGet(pictureKey(footballerId, id));
			return url === "storage_unavailable" || picture === "storage_unavailable"
				? null
				: {
						gone: removedAt !== null,
						clip: { id, url, picture, marked, inReel, reels, watched, note },
					};
		}),
	);
	if (!signed.every((entry) => entry !== null)) return "storage_unavailable";
	const where = (gone: boolean) =>
		signed.filter((entry) => entry.gone === gone).map(({ clip }) => clip);
	return { clips: where(false), removed: where(true) };
}

/**
 * Removes a clip from the footballer's pool, or brings it back. Both are safe to repeat: nothing is
 * written when the clip is already so, which keeps the date of the first removal.
 */
export async function setClipRemoved(
	env: Env,
	footballerId: string,
	clipId: string,
	removed: boolean,
): Promise<"done" | "not_found" | StorageError> {
	if (!UUID.test(clipId)) return "not_found";
	const id = clipId.toLowerCase();
	const table = createClipsTable(env);
	const row = await table.findById(footballerId, id);
	if (typeof row === "string") return row;
	if (!row) return "not_found";
	if (Boolean(row.removed_at) === removed) return "done";
	return table.setRemoved(footballerId, id, removed);
}

/** Saving what is saved already succeeds: the phone repeats a tap it had no answer to. */
export async function saveClip(env: Env, footballerId: string, clipId: string) {
	if (!UUID.test(clipId)) return "not_found" as const;
	return createMarksTable(env).insert(footballerId, clipId.toLowerCase());
}

export async function unsaveClip(env: Env, footballerId: string, clipId: string) {
	if (!UUID.test(clipId)) return "not_found" as const;
	return createMarksTable(env).delete(footballerId, clipId.toLowerCase());
}

/** Like saving, safe to repeat. */
export async function viewClip(env: Env, footballerId: string, clipId: string) {
	if (!UUID.test(clipId)) return "not_found" as const;
	return createViewsTable(env).insert(footballerId, clipId.toLowerCase());
}

/**
 * Stores, replaces or, with an empty text, removes the note on a clip. The same text is not written
 * again: a phone repeats a save whose answer was lost, and the note's date must not move with it.
 */
export async function noteClip(
	env: Env,
	footballerId: string,
	clipId: string,
	body: Record<string, unknown>,
): Promise<"saved" | "invalid_input" | "not_found" | StorageError> {
	if (typeof body.note !== "string") return "invalid_input";
	const note = body.note.trim();
	if (note.length > MAX_NOTE) return "invalid_input";
	if (!UUID.test(clipId)) return "not_found";
	const id = clipId.toLowerCase();
	const table = createNotesTable(env);
	const stored = await table.find(footballerId, id);
	if (typeof stored === "string") return stored;
	// An empty text where there is no note, or the very text that is there.
	if (note === (stored?.note ?? "")) return "saved";
	if (note) return table.put(footballerId, id, note);
	const deleted = await table.delete(footballerId, id);
	return deleted === "deleted" ? "saved" : deleted;
}

export async function watchLink(
	env: Env,
	footballerId: string,
	clipId: string,
): Promise<{ url: string } | ClipError> {
	const row = await createClipsTable(env).findById(footballerId, clipId);
	if (typeof row === "string") return row;
	if (!row) return "not_found";
	const url = await createStorage(env).signGet(clipKey(footballerId, clipId));
	return url === "storage_unavailable" ? url : { url: url.toString() };
}

/**
 * A link that saves the clip under the name it was uploaded with. The file is looked for first,
 * because following a link to nothing would take the page to the bucket's error.
 */
export async function downloadLink(
	env: Env,
	footballerId: string,
	clipId: string,
): Promise<{ url: string } | ClipError> {
	const row = await createClipsTable(env).findById(footballerId, clipId);
	if (typeof row === "string") return row;
	if (!row) return "not_found";
	const storage = createStorage(env);
	const key = clipKey(footballerId, clipId);
	const object = await storage.head(key);
	if (object === null) return "not_found";
	if (object === "storage_unavailable") return object;
	const url = await storage.signDownload(key, row.original_name);
	return url === "storage_unavailable" ? url : { url };
}

/**
 * A clip the footballer sent stays, and when that cannot be asked, nothing is deleted. Otherwise
 * the file first, then the row. If the second step fails the clip stays listed and deleting again
 * finishes the job; the other order could leave footage that nobody can see or remove.
 *
 * Without a row, the file and the picture under the ID go all the same, so nothing is left behind.
 */
export async function deleteClip(
	env: Env,
	footballerId: string,
	clipId: string,
): Promise<"deleted" | ClipError> {
	const table = createClipsTable(env);
	const row = await table.findById(footballerId, clipId);
	if (typeof row === "string") return row;
	const ordered = await createOrdersTable(env).includes(footballerId, clipId);
	if (typeof ordered === "string") return ordered;
	if (ordered) return "ordered";
	const removed = await deleteFiles(env, footballerId, clipId);
	return removed === "deleted" && row ? table.delete(footballerId, clipId) : removed;
}

/**
 * Takes back a file that was uploaded but not sent to the footballer, which would otherwise stay in
 * the bucket, unseen by everyone. The browser asks for this also when the answer to its confirmation
 * was lost, so a clip that is in the pool after all is left alone: only `deleteClip` removes those.
 */
export async function discardUpload(
	env: Env,
	footballerId: string,
	clipId: string,
): Promise<"deleted" | ClipError> {
	const table = createClipsTable(env);
	const row = await table.findById(footballerId, clipId);
	if (typeof row === "string") return row;
	if (row) return "in_pool";
	const ordered = await createOrdersTable(env).includes(footballerId, clipId);
	if (typeof ordered === "string") return ordered;
	if (ordered) return "ordered";
	const removed = await deleteFiles(env, footballerId, clipId);
	// A late confirmation may have added the row meanwhile, and its file is gone.
	return removed === "deleted" ? table.delete(footballerId, clipId) : removed;
}

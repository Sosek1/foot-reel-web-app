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
import { createClipsTable, type StoredClipRow } from "./table.ts";

/** 100 MiB, that size included. */
const MAX_SIZE = 100 * 1024 * 1024;
const MAX_NAME = 255;
const SHA256 = /^[0-9a-f]{64}$/;

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ClipError =
	| "invalid_input"
	| "not_found"
	| "duplicate"
	| "not_uploaded"
	| "file_rejected"
	| "auth_unavailable"
	| StorageError;

export type Clip = { id: string; name: string; size: number; createdAt: string };

type NewClip = { name: string; sha256: string };

const toClip = (row: StoredClipRow): Clip => ({
	id: row.id,
	name: row.original_name,
	size: row.size_bytes,
	createdAt: row.created_at,
});

function validNewClip(body: Record<string, unknown>): NewClip | null {
	const { name, sha256 } = body;
	if (typeof name !== "string" || typeof sha256 !== "string") return null;
	const valid =
		name.length <= MAX_NAME && name.toLowerCase().endsWith(".mp4") && SHA256.test(sha256);
	return valid ? { name, sha256 } : null;
}

const validSize = (size: unknown): size is number =>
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

export type WatchableClip = { id: string; url: string; picture: string };

/**
 * A footballer's whole pool, each clip with its link, so that none has to be asked for during a
 * swipe. One link that cannot be signed fails the whole answer: a partial pool would look complete.
 * The link to a picture is signed without asking whether there is one.
 */
export async function watchableClips(
	env: Env,
	footballerId: string,
): Promise<WatchableClip[] | ClipError> {
	const clips = await listClips(env, footballerId);
	if (typeof clips === "string") return clips;
	const storage = createStorage(env);
	const signed = await Promise.all(
		clips.map(async ({ id }) => {
			const url = await storage.signGet(clipKey(footballerId, id));
			const picture = await storage.signGet(pictureKey(footballerId, id));
			return url === "storage_unavailable" || picture === "storage_unavailable"
				? null
				: { id, url, picture };
		}),
	);
	return signed.every((clip) => clip !== null) ? signed : "storage_unavailable";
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
 * The file first, then the row. If the second step fails the clip stays listed and deleting again
 * finishes the job; the other order could leave footage that nobody can see or remove.
 */
export async function deleteClip(
	env: Env,
	footballerId: string,
	clipId: string,
): Promise<"deleted" | ClipError> {
	const table = createClipsTable(env);
	const row = await table.findById(footballerId, clipId);
	if (typeof row === "string") return row;
	if (!row) return "deleted";
	const removed = await deleteFiles(env, footballerId, clipId);
	return removed === "deleted" ? table.delete(footballerId, clipId) : removed;
}

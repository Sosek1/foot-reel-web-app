// The only places that talk to the `clips`, `clip_marks` and `clip_views` tables.
import { createDb, failed, limited, readAll, type TableError } from "../db.ts";

export type { TableError };

export type ClipRow = {
	id: string;
	footballer_id: string;
	original_name: string;
	size_bytes: number;
	sha256: string;
	batch_id: string;
};

export type StoredClipRow = ClipRow & { created_at: string };

export type InsertResult = "inserted" | "duplicate" | "unknown_footballer" | TableError;

export function createClipsTable(env: Env) {
	const client = createDb(env);
	const clips = () => client.from("clips");

	/** The footballer's one clip with this value, or null. */
	async function find(
		footballerId: string,
		column: "id" | "sha256",
		value: string,
	): Promise<StoredClipRow | null | TableError> {
		const result = await limited(
			"find",
			clips().select("*").eq("footballer_id", footballerId).eq(column, value).limit(1),
		);
		if (typeof result === "string") return result;
		if (result.error) return failed("find", result.error, result.status);
		return (result.data[0] as StoredClipRow | undefined) ?? null;
	}

	return {
		findById: (footballerId: string, clipId: string) => find(footballerId, "id", clipId),
		findByHash: (footballerId: string, sha256: string) => find(footballerId, "sha256", sha256),
		/** All of the footballer's clips, in no useful order. */
		list: (footballerId: string) =>
			readAll<StoredClipRow>("list", (from, to) =>
				clips().select("*").eq("footballer_id", footballerId).order("id").range(from, to),
			),
		/** Reads at most one row, to prove that the table can be read. */
		async probe(): Promise<"ok" | TableError> {
			const result = await limited("probe", clips().select("*").limit(1));
			if (typeof result === "string") return result;
			return result.error ? failed("probe", result.error, result.status) : "ok";
		},
		async insert(row: ClipRow): Promise<InsertResult> {
			const result = await limited("insert", clips().insert(row));
			if (typeof result === "string") return result;
			if (!result.error) return "inserted";
			if (result.error.code === "23505") return "duplicate";
			if (result.error.code === "23503") return "unknown_footballer";
			return failed("insert", result.error, result.status);
		},
		async delete(footballerId: string, clipId: string): Promise<"deleted" | TableError> {
			const result = await limited(
				"delete",
				clips().delete().eq("footballer_id", footballerId).eq("id", clipId),
			);
			if (typeof result === "string") return result;
			return result.error ? failed("delete", result.error, result.status) : "deleted";
		},
	};
}

export type MarkInsertResult = "saved" | "not_found" | TableError;

/** Which clips each footballer saved. The table's keys keep a mark inside the footballer's pool. */
export function createMarksTable(env: Env) {
	const client = createDb(env);
	const marks = () => client.from("clip_marks");

	return {
		/** The IDs of the footballer's saved clips. */
		async list(footballerId: string): Promise<string[] | TableError> {
			const rows = await readAll<{ clip_id: string }>("list marks", (from, to) =>
				marks()
					.select("clip_id")
					.eq("footballer_id", footballerId)
					.order("clip_id")
					.range(from, to),
			);
			return typeof rows === "string" ? rows : rows.map(({ clip_id }) => clip_id);
		},
		async insert(footballerId: string, clipId: string): Promise<MarkInsertResult> {
			const result = await limited(
				"insert mark",
				marks().insert({ footballer_id: footballerId, clip_id: clipId }),
			);
			if (typeof result === "string") return result;
			// Already saved, which is what was asked for.
			if (!result.error || result.error.code === "23505") return "saved";
			if (result.error.code === "23503") return "not_found";
			return failed("insert mark", result.error, result.status);
		},
		async delete(footballerId: string, clipId: string): Promise<"deleted" | TableError> {
			const result = await limited(
				"delete mark",
				marks().delete().eq("footballer_id", footballerId).eq("clip_id", clipId),
			);
			if (typeof result === "string") return result;
			return result.error ? failed("delete mark", result.error, result.status) : "deleted";
		},
		/** Reads at most one row, to prove that the table can be read. */
		async probe(): Promise<"ok" | TableError> {
			const result = await limited("probe marks", marks().select("*").limit(1));
			if (typeof result === "string") return result;
			return result.error ? failed("probe marks", result.error, result.status) : "ok";
		},
	};
}

export type ViewInsertResult = "seen" | "not_found" | TableError;

/** Which clips each footballer watched. The table's keys keep a view inside the footballer's pool. */
export function createViewsTable(env: Env) {
	const client = createDb(env);
	const views = () => client.from("clip_views");

	return {
		/** The IDs of the footballer's watched clips. */
		async list(footballerId: string): Promise<string[] | TableError> {
			const rows = await readAll<{ clip_id: string }>("list views", (from, to) =>
				views()
					.select("clip_id")
					.eq("footballer_id", footballerId)
					.order("clip_id")
					.range(from, to),
			);
			return typeof rows === "string" ? rows : rows.map(({ clip_id }) => clip_id);
		},
		async insert(footballerId: string, clipId: string): Promise<ViewInsertResult> {
			const result = await limited(
				"insert view",
				views().insert({ footballer_id: footballerId, clip_id: clipId }),
			);
			if (typeof result === "string") return result;
			// Already recorded, which is what was asked for.
			if (!result.error || result.error.code === "23505") return "seen";
			if (result.error.code === "23503") return "not_found";
			return failed("insert view", result.error, result.status);
		},
		/** Reads at most one row, to prove that the table can be read. */
		async probe(): Promise<"ok" | TableError> {
			const result = await limited("probe views", views().select("*").limit(1));
			if (typeof result === "string") return result;
			return result.error ? failed("probe views", result.error, result.status) : "ok";
		},
	};
}

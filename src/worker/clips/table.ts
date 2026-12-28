// The one place that talks to the `clips` table, with the secret key and no user session.
import { createClient, type PostgrestError } from "@supabase/supabase-js";
import { TIMED_OUT, withTimeout } from "../auth/timeout.ts";

const TIME_LIMIT_MS = 10_000;
/** The server gives at most this many rows in one answer. */
const PAGE_SIZE = 1000;

export type TableError = "storage_unavailable";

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

/** Never the message or the details: they can hold a file name. */
function failed(operation: string, error?: PostgrestError, status?: number): TableError {
	if (error) {
		console.error(`Supabase table failed: ${operation}`, status, error.code);
	} else {
		console.error(`Supabase table did not answer in time: ${operation}`);
	}
	return "storage_unavailable";
}

export function createClipsTable(env: Env) {
	const client = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
		auth: { persistSession: false, autoRefreshToken: false },
		// The library's own retries would outlast the time limit.
		db: { retry: false },
	});
	const clips = () => client.from("clips");

	async function limited<T>(operation: string, work: PromiseLike<T>): Promise<T | TableError> {
		const result = await withTimeout(Promise.resolve(work), TIME_LIMIT_MS);
		return result === TIMED_OUT ? failed(operation) : result;
	}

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
		async list(footballerId: string): Promise<StoredClipRow[] | TableError> {
			const rows: StoredClipRow[] = [];
			// Read until an empty page: the server may give fewer per page than asked for.
			for (;;) {
				const result = await limited(
					"list",
					clips()
						.select("*")
						.eq("footballer_id", footballerId)
						.order("id")
						.range(rows.length, rows.length + PAGE_SIZE - 1),
				);
				if (typeof result === "string") return result;
				if (result.error) return failed("list", result.error, result.status);
				if (result.data.length === 0) return rows;
				rows.push(...(result.data as StoredClipRow[]));
			}
		},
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

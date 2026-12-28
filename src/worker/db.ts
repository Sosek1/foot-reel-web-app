// What every table client shares: the client with the secret key and no user session, the time
// limit, the reading of long lists and a failure log that holds no content.
import { createClient, type PostgrestError } from "@supabase/supabase-js";
import { TIMED_OUT, withTimeout } from "./auth/timeout.ts";

const TIME_LIMIT_MS = 10_000;
/** The server gives at most this many rows in one answer. */
const PAGE_SIZE = 1000;

export type TableError = "storage_unavailable";

type Answer<T> = { data: T; error: PostgrestError | null; status: number };

/** Never the message or the details: they can hold a file name or a footballer's notes. */
export function failed(operation: string, error?: PostgrestError, status?: number): TableError {
	if (error) {
		console.error(`Supabase table failed: ${operation}`, status, error.code);
	} else {
		console.error(`Supabase table did not answer in time: ${operation}`);
	}
	return "storage_unavailable";
}

export async function limited<T>(
	operation: string,
	work: PromiseLike<T>,
): Promise<T | TableError> {
	const result = await withTimeout(Promise.resolve(work), TIME_LIMIT_MS);
	return result === TIMED_OUT ? failed(operation) : result;
}

/** Page by page until an empty one: the server may give fewer per page than asked for. */
export async function readAll<Row>(
	operation: string,
	page: (from: number, to: number) => PromiseLike<Answer<unknown[] | null>>,
): Promise<Row[] | TableError> {
	const rows: Row[] = [];
	for (;;) {
		const result = await limited(operation, page(rows.length, rows.length + PAGE_SIZE - 1));
		if (typeof result === "string") return result;
		if (result.error) return failed(operation, result.error, result.status);
		if (!result.data || result.data.length === 0) return rows;
		rows.push(...(result.data as Row[]));
	}
}

export const createDb = (env: Env) =>
	createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
		auth: { persistSession: false, autoRefreshToken: false },
		// The library's own retries would outlast the time limit.
		db: { retry: false },
	});

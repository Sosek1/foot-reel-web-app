// A stand-in for Supabase's table API, as far as `clips` uses it: our reading of it, not Supabase.
import { FAKE_SECRET_KEY } from "./fake-auth.ts";

/** The server's own limit on one answer. */
const MAX_ROWS = 1000;

export type FakeRow = Record<string, unknown> & {
	id: string;
	footballer_id: string;
	sha256: string;
	created_at: string;
};

export type TableOperation = "select" | "insert" | "delete";

/** A number is the status to answer with. "denied" is a missing grant. "hang" never answers. */
export type TableFault = number | "network" | "hang" | "denied";

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const failure = (status: number, code: string) => json({ code, message: code }, status);

export function createFakeTables(isAccount: (id: string) => boolean) {
	const rows: FakeRow[] = [];
	const faults = new Map<TableOperation, TableFault>();
	const requests: { operation: TableOperation; search: string }[] = [];

	/** Filters of the `column=eq.value` form. */
	function filtered(params: URLSearchParams) {
		const filters = [...params].filter(([, value]) => value.startsWith("eq."));
		return rows.filter((row) =>
			filters.every(([column, value]) => String(row[column]) === value.slice(3)),
		);
	}

	/** `order=column.asc,column.desc`, then `offset` and `limit`. */
	function selected(params: URLSearchParams) {
		const order = (params.get("order")?.split(",") ?? []).map((part) => part.split("."));
		const sorted = filtered(params).sort((a, b) => {
			for (const [column, direction] of order) {
				const left = String(a[column!]);
				const right = String(b[column!]);
				if (left !== right) return (left < right ? -1 : 1) * (direction === "desc" ? -1 : 1);
			}
			return 0;
		});
		const offset = Number(params.get("offset") ?? 0);
		const limit = Math.min(Number(params.get("limit") ?? MAX_ROWS), MAX_ROWS);
		return sorted.slice(offset, offset + limit);
	}

	function insert(input: Partial<FakeRow>) {
		const row = { created_at: new Date().toISOString(), ...input } as FakeRow;
		const unique = rows.some(
			(other) =>
				other.id === row.id ||
				(other.footballer_id === row.footballer_id && other.sha256 === row.sha256),
		);
		if (unique) return failure(409, "23505");
		if (!isAccount(row.footballer_id)) return failure(409, "23503");
		rows.push(row);
		return new Response(null, { status: 201 });
	}

	async function handle(request: Request): Promise<Response> {
		const url = new URL(request.url);
		if (request.headers.get("apikey") !== FAKE_SECRET_KEY) {
			return json({ message: "Invalid API key" }, 401);
		}
		if (url.pathname !== "/rest/v1/clips") return failure(404, "42P01");
		const operation: TableOperation | null =
			request.method === "GET"
				? "select"
				: request.method === "POST"
					? "insert"
					: request.method === "DELETE"
						? "delete"
						: null;
		if (!operation) return failure(405, "42501");
		requests.push({ operation, search: url.search });

		const fault = faults.get(operation);
		if (fault === "network") throw new TypeError("fetch failed");
		if (fault === "hang") return new Promise<Response>(() => {});
		if (fault === "denied") return failure(403, "42501");
		if (fault !== undefined) return failure(fault, "XX000");

		if (operation === "insert") return insert((await request.json()) as Partial<FakeRow>);
		if (operation === "delete") {
			for (const row of filtered(url.searchParams)) rows.splice(rows.indexOf(row), 1);
			return new Response(null, { status: 204 });
		}
		return json(selected(url.searchParams));
	}

	return { fetch: handle, rows, faults, requests };
}

export type FakeTables = ReturnType<typeof createFakeTables>;

// A stand-in for Supabase's table API, as far as the Worker uses it: our reading of it, not
// Supabase. It knows the six tables with their keys, foreign keys, cascade, upsert and missing grants.
import { FAKE_SECRET_KEY } from "./fake-auth.ts";

/** The server's own limit on one answer. */
const MAX_ROWS = 1000;

export type FakeRow = Record<string, unknown> & {
	id: string;
	footballer_id: string;
	sha256: string;
	created_at: string;
	removed_at?: string | null;
};

export type FakeMark = { footballer_id: string; clip_id: string; created_at: string };

export type FakeView = FakeMark;

export type FakeNote = {
	footballer_id: string;
	clip_id: string;
	note: string;
	updated_at: string;
};

export type FakeOrder = {
	id: string;
	footballer_id: string;
	clip_ids: string[];
	notes: string;
	created_at: string;
};

export type FakeReel = {
	id: string;
	footballer_id: string;
	order_id: string;
	original_name: string;
	size_bytes: number;
	created_at: string;
};

export type TableName = "clips" | "clip_marks" | "clip_views" | "clip_notes" | "orders" | "reels";

export type TableOperation = "select" | "insert" | "update" | "delete";

/** A number is the status to answer with. "denied" is a missing grant. "hang" never answers. */
export type TableFault = number | "network" | "hang" | "denied";

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const failure = (status: number, code: string) => json({ code, message: code }, status);

const OPERATIONS: Record<string, TableOperation> = {
	GET: "select",
	POST: "insert",
	PATCH: "update",
	DELETE: "delete",
};

/** The one column of `clips` that `service_role` may change. */
const CLIP_COLUMN = "removed_at";

/** What `service_role` was not granted. */
const DENIED: Record<TableName, TableOperation[]> = {
	clips: [],
	clip_marks: ["update"],
	clip_views: ["update", "delete"],
	clip_notes: [],
	orders: ["update", "delete"],
	reels: ["update"],
};

type Row = Record<string, unknown>;

/** Parameters of a request that filter nothing. */
const NOT_FILTERS = new Set(["select", "order", "offset", "limit", "on_conflict", "columns"]);

/**
 * Filters of the `column=eq.value`, `column=is.null` and `column=cs.{a,b}` (array contains) forms.
 * Any other throws: letting every row through would hide a wrong filter.
 */
function matching<T extends Row>(rows: T[], params: URLSearchParams): T[] {
	return rows.filter((row) =>
		[...params].every(([column, value]) => {
			if (NOT_FILTERS.has(column)) return true;
			if (value.startsWith("eq.")) return String(row[column]) === value.slice(3);
			if (value === "is.null") return row[column] === null || row[column] === undefined;
			if (value.startsWith("cs.{")) {
				const held = row[column] as string[];
				return value.slice(4, -1).split(",").every((one) => held.includes(one));
			}
			throw new Error(`The fake tables know no filter ${column}=${value}`);
		}),
	);
}

export function createFakeTables(isAccount: (id: string) => boolean) {
	const rows: FakeRow[] = [];
	const marks: FakeMark[] = [];
	const views: FakeView[] = [];
	const notes: FakeNote[] = [];
	const orders: FakeOrder[] = [];
	const reels: FakeReel[] = [];
	const data: Record<TableName, Row[]> = {
		clips: rows,
		clip_marks: marks,
		clip_views: views,
		clip_notes: notes,
		orders,
		reels,
	};
	/** For every table, or for one: "select" or "select orders". */
	const faults = new Map<TableOperation | `${TableOperation} ${TableName}`, TableFault>();
	const requests: { operation: TableOperation; table: TableName; search: string }[] = [];

	/** `order=column.asc,column.desc`, then `offset` and `limit`. */
	function selected(table: TableName, params: URLSearchParams) {
		const order = (params.get("order")?.split(",") ?? []).map((part) => part.split("."));
		const sorted = matching(data[table], params).sort((a, b) => {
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

	const taken = () => failure(409, "23505");
	const orphan = () => failure(409, "23503");
	const stored = () => new Response(null, { status: 201 });
	const now = () => new Date().toISOString();
	/** The database's clock is finer than this one's: two rows never get one time here either. */
	let last = 0;
	const later = () => new Date((last = Math.max(Date.now(), last + 1))).toISOString();

	/** A mark or a view: one for each clip, and only of a clip in the footballer's own pool. */
	function insertOwn(into: FakeMark[], input: Row) {
		const added = { created_at: now(), ...input } as FakeMark;
		const same = (other: FakeMark) =>
			other.footballer_id === added.footballer_id && other.clip_id === added.clip_id;
		if (into.some(same)) return taken();
		const own = rows.some(
			(clip) => clip.footballer_id === added.footballer_id && clip.id === added.clip_id,
		);
		if (!own) return orphan();
		into.push(added);
		return stored();
	}

	/**
	 * One note for each clip, under the same keys as a mark. `merge` is the upsert. PostgreSQL reads
	 * the word `now` as the time of the write.
	 */
	function insertNote(input: Row, merge: boolean) {
		const added = { updated_at: later(), ...input } as FakeNote;
		if (added.updated_at === "now") added.updated_at = later();
		if (added.note === "") return failure(400, "23514");
		const same = notes.find(
			(other) => other.footballer_id === added.footballer_id && other.clip_id === added.clip_id,
		);
		if (same) {
			if (!merge) return taken();
			Object.assign(same, added);
			return stored();
		}
		const own = rows.some(
			(clip) => clip.footballer_id === added.footballer_id && clip.id === added.clip_id,
		);
		if (!own) return orphan();
		notes.push(added);
		return stored();
	}

	const inserts: Record<TableName, (input: Row, merge: boolean) => Response> = {
		clips(input) {
			const row = { created_at: now(), removed_at: null, ...input } as FakeRow;
			const unique = rows.some(
				(other) =>
					other.id === row.id ||
					(other.footballer_id === row.footballer_id && other.sha256 === row.sha256),
			);
			if (unique) return taken();
			if (!isAccount(row.footballer_id)) return orphan();
			rows.push(row);
			return stored();
		},
		clip_marks: (input) => insertOwn(marks, input),
		clip_views: (input) => insertOwn(views, input),
		clip_notes: insertNote,
		orders(input) {
			const order = { notes: "", created_at: now(), ...input } as FakeOrder;
			if (orders.some((other) => other.id === order.id)) return taken();
			if (!isAccount(order.footballer_id)) return orphan();
			if (order.clip_ids.length === 0) return failure(400, "23514");
			orders.push(order);
			return stored();
		},
		reels(input) {
			const reel = { created_at: later(), ...input } as FakeReel;
			if (reels.some((other) => other.id === reel.id)) return taken();
			const ordered = orders.some(
				(order) => order.footballer_id === reel.footballer_id && order.id === reel.order_id,
			);
			if (!ordered) return orphan();
			reels.push(reel);
			return stored();
		},
	};

	function remove(table: TableName, params: URLSearchParams) {
		// The foreign key of `reels`, which does not cascade.
		const held = (row: Row) => reels.some(({ order_id }) => order_id === row.id);
		if (table === "orders" && matching(data[table], params).some(held)) return orphan();
		for (const row of matching(data[table], params)) {
			data[table].splice(data[table].indexOf(row), 1);
			if (table !== "clips") continue;
			// `on delete cascade`: a clip takes its saved mark, its view and its note with it.
			const own: { clip_id: string }[][] = [marks, views, notes];
			for (const list of own) {
				for (const one of list.filter(({ clip_id }) => clip_id === row.id)) {
					list.splice(list.indexOf(one), 1);
				}
			}
		}
		return new Response(null, { status: 204 });
	}

	async function handle(request: Request): Promise<Response> {
		const url = new URL(request.url);
		if (request.headers.get("apikey") !== FAKE_SECRET_KEY) {
			return json({ message: "Invalid API key" }, 401);
		}
		const table = url.pathname.replace("/rest/v1/", "") as TableName;
		if (!Object.hasOwn(data, table)) return failure(404, "42P01");
		const operation = OPERATIONS[request.method];
		if (!operation) return failure(405, "42501");
		requests.push({ operation, table, search: url.search });

		const fault = faults.get(`${operation} ${table}`) ?? faults.get(operation);
		if (fault === "network") throw new TypeError("fetch failed");
		if (fault === "hang") return new Promise<Response>(() => {});
		if (fault === "denied") return failure(403, "42501");
		// 2xx stands for a grant that should not be there: the request goes through.
		if (fault !== undefined && fault >= 300) return failure(fault, "XX000");
		if (fault === undefined && DENIED[table].includes(operation)) return failure(403, "42501");

		if (operation === "insert") {
			const merge =
				url.searchParams.has("on_conflict") &&
				(request.headers.get("prefer") ?? "").includes("resolution=merge-duplicates");
			return inserts[table]((await request.json()) as Row, merge);
		}
		if (operation === "delete") return remove(table, url.searchParams);
		if (operation === "update") {
			const changes = (await request.json()) as Row;
			if (table === "clips") {
				const allowed = Object.keys(changes).every((column) => column === CLIP_COLUMN);
				if (fault === undefined && !allowed) return failure(403, "42501");
				if (changes[CLIP_COLUMN] === "now") changes[CLIP_COLUMN] = now();
			}
			const changed = matching(data[table], url.searchParams);
			for (const row of changed) Object.assign(row, changes);
			return (request.headers.get("prefer") ?? "").includes("return=representation")
				? json(changed)
				: new Response(null, { status: 204 });
		}
		return json(selected(table, url.searchParams));
	}

	return { fetch: handle, rows, marks, views, notes, orders, reels, faults, requests };
}

export type FakeTables = ReturnType<typeof createFakeTables>;

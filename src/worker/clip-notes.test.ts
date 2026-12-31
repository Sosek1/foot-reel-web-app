import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeAuth, FAKE_SECRET_KEY, type FakeAuth } from "../../test/fake-auth.ts";
import { createFakeR2, type FakeR2 } from "../../test/fake-r2.ts";
import { createFakeTables, type FakeTables } from "../../test/fake-tables.ts";
import app from "./index.ts";

let auth: FakeAuth;
let r2: FakeR2;
let tables: FakeTables;
let env: Env;
let footballer: string;
let other: string;
let cookies: { admin: string; footballer: string; other: string };
let logged: string[];

async function logIn(email: string) {
	const response = await app.request(
		"/api/login",
		{
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ email, password: "password" }),
		},
		env,
	);
	return response.headers
		.getSetCookie()
		.map((line) => line.split(";")[0])
		.join("; ");
}

beforeEach(async () => {
	auth = createFakeAuth();
	const add = (email: string, role: string) =>
		auth.addUser({ email, password: "password", app_metadata: { role, name: email } }).id;
	footballer = add("franek@example.com", "footballer");
	other = add("olek@example.com", "footballer");
	add("admin@example.com", "admin");
	r2 = createFakeR2();
	tables = createFakeTables((id) => auth.users.has(id));
	env = {
		SUPABASE_URL: "http://fake.test",
		SUPABASE_SECRET_KEY: FAKE_SECRET_KEY,
		R2_ACCESS_KEY_ID: "local-key",
		R2_SECRET_ACCESS_KEY: "local-secret",
		R2_S3_URL: "http://r2.test/foot-reel-clips",
		CLIPS: r2.binding,
		COMMIT_SHA: "test",
	} as unknown as Env;
	vi.stubGlobal("fetch", (input: RequestInfo, init?: RequestInit) => {
		const request = new Request(input, init);
		const { pathname } = new URL(request.url);
		return (pathname.startsWith("/rest/") ? tables : auth).fetch(request);
	});
	logged = [];
	for (const method of ["log", "warn", "error"] as const) {
		vi.spyOn(console, method).mockImplementation((...parts: unknown[]) => {
			logged.push(parts.map(String).join(" "));
		});
	}
	cookies = {
		admin: await logIn("admin@example.com"),
		footballer: await logIn("franek@example.com"),
		other: await logIn("olek@example.com"),
	};
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

function call(method: string, path: string, body?: unknown, cookie = cookies.footballer) {
	return app.request(
		path,
		{
			method,
			headers: { "content-type": "application/json", cookie },
			body: body === undefined ? undefined : JSON.stringify(body),
		},
		env,
	);
}

const uuid = () => crypto.randomUUID();

/** A clip in a pool, with its file and picture. */
function clip(owner = footballer) {
	const id = uuid();
	tables.rows.push({
		id,
		footballer_id: owner,
		original_name: `${id}.mp4`,
		size_bytes: 1,
		sha256: id,
		batch_id: "11111111-1111-4111-8111-111111111111",
		created_at: "2026-01-01T00:00:00+00:00",
	});
	r2.objects.set(`footballers/${owner}/${id}.mp4`, 1);
	r2.objects.set(`footballers/${owner}/${id}.jpg`, 1);
	return id;
}

const put = (id: string, note: unknown, cookie?: string) =>
	call("PUT", `/api/clips/${id}/note`, { note }, cookie);

type Noted = { id: string; note: string };

async function notes(cookie?: string) {
	const response = await call("GET", "/api/clips", undefined, cookie);
	expect(response.status).toBe(200);
	const { clips } = (await response.json()) as { clips: Noted[] };
	return Object.fromEntries(clips.map(({ id, note }) => [id, note]));
}

type AdminClip = { id: string; note: string; noteChangedAt: string | null };

const readOrder = (id: string) => call("GET", `/api/admin/orders/${id}`, undefined, cookies.admin);

async function orderClips(id: string) {
	const response = await readOrder(id);
	expect(response.status).toBe(200);
	return ((await response.json()) as { order: { clips: AdminClip[] } }).order.clips;
}

function order(clipIds: string[], createdAt: string) {
	const id = uuid();
	tables.orders.push({
		id,
		footballer_id: footballer,
		clip_ids: clipIds,
		notes: "",
		created_at: createdAt,
	});
	return id;
}

async function expectError(response: Response, status: number, error: string) {
	expect(response.status).toBe(status);
	expect(await response.json()).toEqual({ error });
}

/** Sets the stored date back, so that a write shows. */
const age = (date = "2026-01-02T00:00:00+00:00") => {
	for (const one of tables.notes) one.updated_at = date;
};

describe("a note on a clip", () => {
	it("is stored, replaced and removed", async () => {
		const a = clip();
		const b = clip();

		expect((await put(a, "  zwolnij przed strzałem \n")).status).toBe(204);
		expect(await notes()).toEqual({ [a]: "zwolnij przed strzałem", [b]: "" });
		expect((await put(a.toUpperCase(), "od początku akcji")).status).toBe(204);
		expect(await notes()).toEqual({ [a]: "od początku akcji", [b]: "" });
		expect(tables.notes).toHaveLength(1);
		expect((await put(a, "")).status).toBe(204);
		expect((await put(a, "")).status).toBe(204);
		expect(tables.notes).toEqual([]);
		expect(await notes()).toEqual({ [a]: "", [b]: "" });
	});

	it("keeps its date when the same text is stored again, and moves it with a new one", async () => {
		const a = clip();
		await put(a, "uwaga");
		age();

		expect((await put(a, " uwaga ")).status).toBe(204);
		expect(tables.notes[0]!.updated_at).toBe("2026-01-02T00:00:00+00:00");
		expect((await put(a, "inna uwaga")).status).toBe(204);
		expect(Date.parse(tables.notes[0]!.updated_at)).toBeGreaterThan(
			Date.parse("2026-01-02T00:00:00+00:00"),
		);
	});

	it("is dated by the database, not by the Worker", async () => {
		const a = clip();
		const bodies: unknown[] = [];
		const fetch = tables.fetch;
		tables.fetch = async (request: Request) => {
			if (request.method === "POST") bodies.push(await request.clone().json());
			return fetch(request);
		};

		await put(a, "uwaga");

		expect(bodies).toEqual([expect.objectContaining({ updated_at: "now" })]);
	});

	it("takes 300 characters and not 301; whitespace alone removes it", async () => {
		const a = clip();

		expect((await put(a, `  ${"a".repeat(300)}  `)).status).toBe(204);
		expect((await notes())[a]).toBe("a".repeat(300));
		await expectError(await put(a, "b".repeat(301)), 400, "invalid_input");
		expect((await notes())[a]).toBe("a".repeat(300));
		expect((await put(a, " \n\t ")).status).toBe(204);
		expect(tables.notes).toEqual([]);
	});

	it("must be a text", async () => {
		const a = clip();
		for (const note of [undefined, null, 5, ["a"]]) {
			await expectError(await put(a, note), 400, "invalid_input");
		}
		expect(tables.notes).toEqual([]);
	});

	it("is refused for a bad ID and for a clip outside the own pool", async () => {
		const theirs = clip(other);

		await expectError(await put("nie-id", "uwaga"), 404, "not_found");
		await expectError(await put("nie-id", ""), 404, "not_found");
		await expectError(await put(uuid(), "uwaga"), 404, "not_found");
		await expectError(await put(theirs, "uwaga"), 404, "not_found");
		expect(tables.notes).toEqual([]);
	});

	it("never shows or removes another footballer's note", async () => {
		const theirs = clip(other);
		await put(theirs, "cudza uwaga", cookies.other);

		expect(await notes()).toEqual({});
		expect((await put(theirs, "")).status).toBe(204);
		expect(await notes(cookies.other)).toEqual({ [theirs]: "cudza uwaga" });
	});

	it("is refused without a footballer's session", async () => {
		const a = clip();
		expect((await put(a, "uwaga", "")).status).toBe(401);
		expect((await put(a, "uwaga", cookies.admin)).status).toBe(403);
		expect(tables.notes).toEqual([]);
	});

	it.each(["select", "insert", "delete"] as const)(
		"answers 503 when %s of notes fails",
		async (operation) => {
			const a = clip();
			if (operation === "delete") await put(a, "uwaga");
			tables.faults.set(`${operation} clip_notes`, "denied");

			await expectError(
				await put(a, operation === "delete" ? "" : "uwaga"),
				503,
				"storage_unavailable",
			);
		},
	);

	it("fails both lists when notes cannot be read", async () => {
		const id = order([clip()], "2026-02-01T00:00:00+00:00");
		tables.faults.set("select clip_notes", "denied");

		await expectError(await call("GET", "/api/clips"), 503, "storage_unavailable");
		await expectError(await readOrder(id), 503, "storage_unavailable");
	});
});

describe("notes in the administrator's order", () => {
	it("gives the current note, and its date only when it is newer than the order", async () => {
		const [older, newer, none] = [clip(), clip(), clip()];
		await put(older, "sprzed wysłania");
		age("2026-02-01T00:00:00.000+00:00");
		const id = order([older, newer, none], "2026-02-01T00:00:00+00:00");
		await put(newer, "po wysłaniu");

		const changed = tables.notes.find((one) => one.clip_id === newer)!.updated_at;
		expect(await orderClips(id)).toEqual([
			expect.objectContaining({ id: older, note: "sprzed wysłania", noteChangedAt: null }),
			expect.objectContaining({ id: newer, note: "po wysłaniu", noteChangedAt: changed }),
			expect.objectContaining({ id: none, note: "", noteChangedAt: null }),
		]);
	});

	it("shows one note in both orders of a clip, each judged by its own time", async () => {
		const a = clip();
		await put(a, "uwaga");
		age("2026-03-01T00:00:00+00:00");
		const first = order([a], "2026-02-01T00:00:00+00:00");
		const second = order([a], "2026-04-01T00:00:00+00:00");

		expect(await orderClips(first)).toEqual([
			expect.objectContaining({ note: "uwaga", noteChangedAt: "2026-03-01T00:00:00+00:00" }),
		]);
		expect(await orderClips(second)).toEqual([
			expect.objectContaining({ note: "uwaga", noteChangedAt: null }),
		]);
	});

	it("has no note for a clip that left the pool, and a deleted clip takes its note along", async () => {
		const a = clip();
		await put(a, "uwaga");
		const id = order([a], "2026-02-01T00:00:00+00:00");

		const response = await call(
			"DELETE",
			`/api/admin/footballers/${footballer}/clips/${a}`,
			undefined,
			cookies.admin,
		);
		// An ordered clip cannot be deleted through the app, so the row goes by hand.
		expect(response.status).toBe(409);
		tables.rows.splice(0);
		expect(await orderClips(id)).toEqual([
			{ id: a, name: null, picture: null, note: "", noteChangedAt: null },
		]);
	});

	it("loses the note of a deleted clip", async () => {
		const a = clip();
		await put(a, "uwaga");

		const response = await call(
			"DELETE",
			`/api/admin/footballers/${footballer}/clips/${a}`,
			undefined,
			cookies.admin,
		);

		expect(response.status).toBe(204);
		expect(tables.notes).toEqual([]);
	});
});

describe("the log", () => {
	it("never holds a note's text", async () => {
		const a = clip();
		const id = order([a], "2026-02-01T00:00:00+00:00");
		const note = "moja tajna uwaga";
		const faults = [
			"select clip_notes",
			"insert clip_notes",
			"select clips",
			"select clip_marks",
			"select clip_views",
			"select orders",
		] as const;
		for (const fault of faults) {
			tables.faults.set(fault, "denied");
			await put(a, note);
			await call("GET", "/api/clips");
			await readOrder(id);
			await call("GET", `/api/admin/footballers/${footballer}/clips`, undefined, cookies.admin);
			tables.faults.clear();
		}

		expect(logged.length).toBeGreaterThan(0);
		const text = logged.join("\n");
		for (const secret of [note, a, FAKE_SECRET_KEY]) expect(text).not.toContain(secret);
	});
});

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

const mark = (id: string, cookie?: string) => call("PUT", `/api/clips/${id}/mark`, undefined, cookie);
const unmark = (id: string) => call("DELETE", `/api/clips/${id}/mark`);
const send = (id: string, clipIds: unknown, notes: unknown = "", cookie?: string) =>
	call("PUT", `/api/orders/${id}`, { clipIds, notes }, cookie);

type Watchable = { id: string; marked: boolean; inReel: boolean };
type Order = { id: string; clipIds: string[]; notes: string; createdAt: string };

async function flags() {
	const response = await call("GET", "/api/clips");
	expect(response.status).toBe(200);
	const { clips } = (await response.json()) as { clips: Watchable[] };
	return Object.fromEntries(clips.map(({ id, marked, inReel }) => [id, { marked, inReel }]));
}

async function orderList(cookie?: string) {
	const response = await call("GET", "/api/orders", undefined, cookie);
	expect(response.status).toBe(200);
	return ((await response.json()) as { orders: Order[] }).orders;
}

async function expectError(response: Response, status: number, error: string) {
	expect(response.status).toBe(status);
	expect(await response.json()).toEqual({ error });
}

describe("saving clips", () => {
	it("saves and un-saves, each also when repeated, and says so in the list", async () => {
		const first = clip();
		const second = clip();

		expect((await mark(first)).status).toBe(204);
		expect((await mark(first.toUpperCase())).status).toBe(204);
		expect(tables.marks).toHaveLength(1);
		expect(await flags()).toEqual({
			[first]: { marked: true, inReel: false },
			[second]: { marked: false, inReel: false },
		});

		expect((await unmark(first)).status).toBe(204);
		expect((await unmark(first)).status).toBe(204);
		expect((await flags())[first]?.marked).toBe(false);
	});

	it("does not save another footballer's clip, one that is gone or a malformed ID", async () => {
		await expectError(await mark(clip(other)), 404, "not_found");
		await expectError(await mark(uuid()), 404, "not_found");
		await expectError(await mark("clip"), 404, "not_found");
		await expectError(await unmark("clip"), 404, "not_found");
		expect(tables.marks).toEqual([]);
	});

	it("leaves another footballer's mark alone", async () => {
		const theirs = clip(other);
		await mark(theirs, cookies.other);

		expect((await unmark(theirs)).status).toBe(204);

		expect(tables.marks).toHaveLength(1);
	});

	it("answers 503 to the list when saves cannot be read, so nothing looks lost", async () => {
		clip();
		tables.faults.set("select clip_marks", 500);
		await expectError(await call("GET", "/api/clips"), 503, "storage_unavailable");
		tables.faults.clear();
		tables.faults.set("select orders", 500);
		await expectError(await call("GET", "/api/clips"), 503, "storage_unavailable");
	});
});

describe("sending an order", () => {
	it("stores it and lists it, newest first", async () => {
		const [a, b] = [clip(), clip()];
		const first = uuid();
		const second = uuid();

		const response = await send(first, [a, b.toUpperCase()], "  szybkie tempo  ");

		const order = { id: first, clipIds: [a, b], notes: "szybkie tempo", createdAt: expect.any(String), reel: null };
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ order });
		tables.orders[0]!.created_at = "2026-01-01T00:00:00+00:00";
		await send(second, [a]);
		expect((await orderList()).map(({ id }) => id)).toEqual([second, first]);
		expect(await orderList(cookies.other)).toEqual([]);
	});

	it("leaves every save as it was, and marks its clips as in a reel", async () => {
		const [sent, saved, neither] = [clip(), clip(), clip()];
		await mark(sent);
		await mark(saved);

		expect((await send(uuid(), [sent])).status).toBe(200);

		expect(await flags()).toEqual({
			[sent]: { marked: true, inReel: true },
			[saved]: { marked: true, inReel: false },
			[neither]: { marked: false, inReel: false },
		});
	});

	it("takes the same clips again, as another order", async () => {
		const a = clip();
		await send(uuid(), [a]);
		expect((await send(uuid(), [a])).status).toBe(200);
		expect(tables.orders).toHaveLength(2);
	});

	it("answers a repeat with the stored order, whatever the repeat carries", async () => {
		const [a, b] = [clip(), clip()];
		const id = uuid();
		const first = await (await send(id, [a], "pierwsze")).json();

		const same = await send(id, [a], "pierwsze");
		const changed = await send(id, [b, uuid()], "drugie");

		expect(await same.json()).toEqual(first);
		expect(changed.status).toBe(200);
		expect(await changed.json()).toEqual(first);
		expect(tables.orders).toHaveLength(1);
	});

	it("keeps one row when two sends overtake each other", async () => {
		const a = clip();
		const id = uuid();

		const answers = await Promise.all([send(id, [a]), send(id, [a])]);

		expect(answers.map(({ status }) => status)).toEqual([200, 200]);
		expect(tables.orders).toHaveLength(1);
	});

	it("gives nothing of another footballer's order under its ID", async () => {
		const id = uuid();
		await send(id, [clip(other)], "tajne", cookies.other);

		await expectError(await send(id, [clip()]), 409, "id_taken");
		expect(tables.orders).toHaveLength(1);
	});

	it.each([
		["no clips", () => ({ clipIds: [] })],
		["clips that are not a list", () => ({ clipIds: "all" })],
		["a repeated clip", (a: string) => ({ clipIds: [a, a.toUpperCase()] })],
		["a malformed clip ID", (a: string) => ({ clipIds: [a, "clip"] })],
		["notes that are not text", (a: string) => ({ clipIds: [a], notes: 5 })],
		["1001 characters", (a: string) => ({ clipIds: [a], notes: "x".repeat(1001) })],
	] as [string, (a: string) => { clipIds: unknown; notes?: unknown }][])(
		"refuses %s",
		async (_, make) => {
			const { clipIds, notes = "" } = make(clip());
			await expectError(await send(uuid(), clipIds, notes), 400, "invalid_input");
			expect(tables.orders).toEqual([]);
		},
	);

	it("refuses a malformed order ID and a body that is not JSON", async () => {
		await expectError(await send("order", [clip()]), 400, "invalid_input");
		await expectError(await call("PUT", `/api/orders/${uuid()}`), 400, "invalid_input");
	});

	it("takes 1000 characters, counted after trimming", async () => {
		const response = await send(uuid(), [clip()], ` ${"x".repeat(1000)} `);
		expect(response.status).toBe(200);
	});

	it.each([
		["that is gone", () => uuid()],
		["of another footballer", () => clip(other)],
	])("stores nothing when a clip is one %s", async (_, outside) => {
		await expectError(await send(uuid(), [clip(), outside()]), 409, "clips_gone");
		expect(tables.orders).toEqual([]);
	});
});

describe("the reels of a clip in the list", () => {
	async function reelsOf(cookie?: string) {
		const response = await call("GET", "/api/clips", undefined, cookie);
		expect(response.status).toBe(200);
		const { clips, removed } = (await response.json()) as Record<
			"clips" | "removed",
			{ id: string; reels: { id: string; createdAt: string }[] }[]
		>;
		return Object.fromEntries([...clips, ...removed].map(({ id, reels }) => [id, reels]));
	}

	it("names each order that holds the clip, newest first, and none for a clip in none", async () => {
		const [twice, once, never] = [clip(), clip(), clip()];
		const [older, newer] = [uuid(), uuid()];
		await send(older, [twice, once]);
		tables.orders[0]!.created_at = "2026-01-01T10:00:00+00:00";
		await send(newer, [twice]);
		tables.orders[1]!.created_at = "2026-02-01T10:00:00+00:00";
		// A removed clip keeps its reels.
		await call("PUT", `/api/clips/${once}/removed`);

		expect(await reelsOf()).toEqual({
			[twice]: [
				{ id: newer, createdAt: "2026-02-01T10:00:00+00:00" },
				{ id: older, createdAt: "2026-01-01T10:00:00+00:00" },
			],
			[once]: [{ id: older, createdAt: "2026-01-01T10:00:00+00:00" }],
			[never]: [],
		});
	});

	it("never names another footballer's order", async () => {
		const mine = clip();
		const theirs = clip(other);
		await send(uuid(), [theirs], "", cookies.other);
		// Not something the app can write: an order of another footballer with my clip's ID.
		tables.orders.push({ ...tables.orders[0]!, id: uuid(), clip_ids: [mine] });

		expect(await reelsOf()).toEqual({ [mine]: [] });
	});
});

describe("deleting a clip that was sent", () => {
	const remove = (id: string) =>
		call("DELETE", `/api/admin/footballers/${footballer}/clips/${id}`, undefined, cookies.admin);

	it("is refused, and its file, picture and row stay", async () => {
		const a = clip();
		await send(uuid(), [clip(), a]);

		await expectError(await remove(a), 409, "ordered");

		expect(tables.rows.map(({ id }) => id)).toContain(a);
		expect(r2.objects.has(`footballers/${footballer}/${a}.mp4`)).toBe(true);
		expect(r2.objects.has(`footballers/${footballer}/${a}.jpg`)).toBe(true);
	});

	it("deletes nothing when orders cannot be read", async () => {
		const a = clip();
		tables.faults.set("select orders", 500);

		await expectError(await remove(a), 503, "storage_unavailable");

		expect(tables.rows).toHaveLength(1);
		expect(r2.objects.size).toBe(2);
	});

	it("is allowed for a clip that was only saved, and takes the save with it", async () => {
		const a = clip();
		await mark(a);

		expect((await remove(a)).status).toBe(204);

		expect(tables.marks).toEqual([]);
		expect(tables.rows).toEqual([]);
	});
});

describe("access and faults of the new routes", () => {
	const id = "22222222-2222-4222-8222-222222222222";
	const routes = [
		["PUT", `/api/clips/${id}/mark`, "insert clip_marks"],
		["DELETE", `/api/clips/${id}/mark`, "delete clip_marks"],
		["GET", "/api/orders", "select orders"],
		["PUT", `/api/orders/${id}`, "insert orders"],
	] as const;

	const bodyFor = (method: string) =>
		method === "PUT" ? { clipIds: [clip()], notes: "" } : undefined;

	it.each(routes)("is closed to strangers and administrators: %s %s", async (method, path) => {
		const body = bodyFor(method);
		await expectError(await call(method, path, body, ""), 401, "unauthenticated");
		await expectError(await call(method, path, body, cookies.admin), 403, "no_access");
		expect(tables.requests).toEqual([]);
	});

	it.each(routes)("answers 503 when the table fails: %s %s", async (method, path, fault) => {
		const body = bodyFor(method);
		tables.faults.set(fault, "network");
		await expectError(await call(method, path, body), 503, "storage_unavailable");
	});

	it.each(routes)("answers 503 when the session cannot be checked: %s %s", async (method, path) => {
		const body = bodyFor(method);
		auth.faults.set("user", "network");
		auth.faults.set("jwks", "network");
		await expectError(await call(method, path, body), 503, "auth_unavailable");
		expect(tables.requests).toEqual([]);
	});

	it("never logs notes, keys or links", async () => {
		const a = clip();
		const notes = "moja tajna uwaga";
		for (const fault of ["select orders", "select clips", "insert orders"] as const) {
			tables.faults.set(fault, "denied");
			await send(uuid(), [a], notes);
			await call("GET", "/api/clips");
			tables.faults.clear();
		}
		tables.faults.set("insert clip_marks", "denied");
		await mark(a);

		expect(logged.length).toBeGreaterThan(0);
		const text = logged.join("\n");
		for (const secret of [notes, a, "X-Amz", "footballers/", FAKE_SECRET_KEY]) {
			expect(text).not.toContain(secret);
		}
	});
});

describe("watched clips", () => {
	const view = (id: string, cookie?: string) =>
		call("PUT", `/api/clips/${id}/view`, undefined, cookie);

	async function watched(cookie?: string) {
		const response = await call("GET", "/api/clips", undefined, cookie);
		expect(response.status).toBe(200);
		const { clips } = (await response.json()) as { clips: { id: string; watched: boolean }[] };
		return Object.fromEntries(clips.map((one) => [one.id, one.watched]));
	}

	it("records a view once however often it is sent", async () => {
		const [first, second] = [clip(), clip()];

		expect((await view(first)).status).toBe(204);
		expect((await view(first.toUpperCase())).status).toBe(204);

		expect(tables.views).toHaveLength(1);
		expect(await watched()).toEqual({ [first]: true, [second]: false });
	});

	it("records nothing for another footballer's clip, one that is gone or a malformed ID", async () => {
		await expectError(await view(clip(other)), 404, "not_found");
		await expectError(await view(uuid()), 404, "not_found");
		await expectError(await view("clip"), 404, "not_found");
		expect(tables.views).toEqual([]);
	});

	it("is closed to strangers and administrators", async () => {
		const id = clip();
		await expectError(await view(id, ""), 401, "unauthenticated");
		await expectError(await view(id, cookies.admin), 403, "no_access");
		expect(tables.requests).toEqual([]);
	});

	it("never shows another footballer's views", async () => {
		const mine = clip();
		await view(clip(other), cookies.other);

		expect(await watched()).toEqual({ [mine]: false });
	});

	it("takes a view along with its deleted clip", async () => {
		const id = clip();
		await view(id);

		const response = await call(
			"DELETE",
			`/api/admin/footballers/${footballer}/clips/${id}`,
			undefined,
			cookies.admin,
		);

		expect(response.status).toBe(204);
		expect(tables.views).toEqual([]);
	});

	it("answers 503 to the list when views cannot be read, so nothing looks new again", async () => {
		clip();
		tables.faults.set("select clip_views", 500);
		await expectError(await call("GET", "/api/clips"), 503, "storage_unavailable");
	});

	it("answers 503 when a view cannot be stored", async () => {
		const id = clip();
		tables.faults.set("insert clip_views", 500);
		await expectError(await view(id), 503, "storage_unavailable");
	});
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeAuth, FAKE_SECRET_KEY, type FakeAuth } from "../../test/fake-auth.ts";
import { createFakeR2, type FakeR2 } from "../../test/fake-r2.ts";
import { createFakeTables, type FakeTables } from "../../test/fake-tables.ts";
import app from "./index.ts";

let auth: FakeAuth;
let r2: FakeR2;
let tables: FakeTables;
let env: Env;
let franek: string;
let olek: string;
let cookies: { admin: string; footballer: string };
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
	const add = (email: string, role: string, name: string) =>
		auth.addUser({ email, password: "password", app_metadata: { role, name } }).id;
	franek = add("franek@example.com", "footballer", "Franek");
	olek = add("olek@example.com", "footballer", "Olek");
	add("admin@example.com", "admin", "Admin");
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
	};
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const get = (path: string, cookie = cookies.admin) =>
	app.request(`/api/admin/${path}`, { headers: { cookie } }, env);

function clip(owner: string, name = "01_06m10s.mp4") {
	const id = crypto.randomUUID();
	tables.rows.push({
		id,
		footballer_id: owner,
		original_name: name,
		size_bytes: 1,
		sha256: id,
		batch_id: "11111111-1111-4111-8111-111111111111",
		created_at: "2026-01-01T00:00:00+00:00",
	});
	r2.objects.set(`footballers/${owner}/${id}.mp4`, 1);
	r2.objects.set(`footballers/${owner}/${id}.jpg`, 1);
	return id;
}

function order(owner: string, clipIds: string[], createdAt: string, notes = "") {
	const id = crypto.randomUUID();
	tables.orders.push({ id, footballer_id: owner, clip_ids: clipIds, notes, created_at: createdAt });
	return id;
}

function reel(owner: string, orderId: string) {
	const id = crypto.randomUUID();
	tables.reels.push({
		id,
		footballer_id: owner,
		order_id: orderId,
		original_name: "rolka.mp4",
		size_bytes: 1,
		created_at: "2026-04-01T00:00:00+00:00",
	});
	r2.objects.set(`footballers/${owner}/reels/${orderId}/${id}.mp4`, 1);
	return id;
}

const path = (link: string) => new URL(link).pathname;

async function expectError(response: Response, status: number, error: string) {
	expect(response.status).toBe(status);
	expect(await response.json()).toEqual({ error });
}

type Counts = { id: string; waiting: number; reels: number; clips: number };
type List = {
	footballers: (Counts & { name: string; email: string })[];
	unknown: Counts[];
};
type Own = {
	id: string;
	createdAt: string;
	notes: string;
	clipCount: number;
	pictures: string[];
	reel: { id: string; picture: string } | null;
};

async function list() {
	const response = await get("footballers");
	expect(response.status).toBe(200);
	return (await response.json()) as List;
}

async function counts(id: string) {
	const { waiting, reels, clips } = (await list()).footballers.find((one) => one.id === id)!;
	return { waiting, reels, clips };
}

async function ownOrders(id: string) {
	const response = await get(`footballers/${id}/orders`);
	expect(response.status).toBe(200);
	return ((await response.json()) as { orders: Own[] }).orders;
}

const AT = "2026-02-01T10:00:00+00:00";

describe("GET /api/admin/footballers", () => {
	it("counts nothing for a footballer without orders and clips", async () => {
		expect(await list()).toEqual({
			footballers: [
				{ id: franek, name: "Franek", email: "franek@example.com", waiting: 0, reels: 0, clips: 0 },
				{ id: olek, name: "Olek", email: "olek@example.com", waiting: 0, reels: 0, clips: 0 },
			],
			unknown: [],
		});
	});

	it("counts waiting and ready orders apart, an order with two reels once", async () => {
		const id = clip(franek);
		order(franek, [id], AT);
		const ready = order(franek, [id], AT);
		reel(franek, ready);
		reel(franek, ready);
		order(olek, [clip(olek)], AT);

		expect(await counts(franek)).toEqual({ waiting: 1, reels: 1, clips: 1 });
		expect(await counts(olek)).toEqual({ waiting: 1, reels: 0, clips: 1 });
	});

	it("counts an order as waiting again after its reel is removed", async () => {
		const orderId = order(franek, [clip(franek)], AT);
		const reelId = reel(franek, orderId);
		expect(await counts(franek)).toMatchObject({ waiting: 0, reels: 1 });

		const removed = await app.request(
			`/api/admin/orders/${orderId}/reel/${reelId}`,
			{ method: "DELETE", headers: { cookie: cookies.admin, "content-type": "application/json" } },
			env,
		);

		expect(removed.status).toBe(204);
		expect(await counts(franek)).toMatchObject({ waiting: 1, reels: 0 });
	});

	it("does not count a clip the footballer removed", async () => {
		clip(franek);
		const gone = clip(franek);
		tables.rows.find((row) => row.id === gone)!.removed_at = AT;

		expect(await counts(franek)).toMatchObject({ clips: 1 });
	});

	it("counts beyond one answer of the database", async () => {
		const ids = Array.from({ length: 1001 }, () => clip(franek));
		for (const id of ids) order(franek, [id], AT);

		expect(await counts(franek)).toEqual({ waiting: 1001, reels: 0, clips: 1001 });
	});

	it("counts once a row that moved to the next page and came twice", async () => {
		order(franek, [clip(franek)], AT);
		tables.orders.push({ ...tables.orders[0]! });
		tables.rows.push({ ...tables.rows[0]! });

		expect(await counts(franek)).toEqual({ waiting: 1, reels: 0, clips: 1 });
	});

	it("counts a reel beyond the first 1000 rows", async () => {
		const many = order(franek, [clip(franek)], AT);
		const last = order(olek, [clip(olek)], AT);
		for (let i = 0; i < 1000; i++) reel(franek, many);
		reel(olek, last);
		tables.reels.at(-1)!.created_at = "2025-01-01T00:00:00+00:00";

		expect(await counts(olek)).toMatchObject({ waiting: 0, reels: 1 });
	});

	it("gives the orders of an account whose role was changed apart from the footballers", async () => {
		const theirs = clip(franek);
		order(franek, [theirs], AT);
		reel(franek, order(franek, [theirs], AT));
		auth.users.get(franek)!.app_metadata.role = "admin";
		// Without an order it is in neither list, whatever clips it holds.
		clip(olek);
		auth.users.get(olek)!.app_metadata.role = "other";

		expect(await list()).toEqual({
			footballers: [],
			unknown: [{ id: franek, waiting: 1, reels: 1, clips: 1 }],
		});
	});

	it.each([
		["orders", "storage_unavailable"],
		["reels", "storage_unavailable"],
		["clips", "storage_unavailable"],
		["accounts", "auth_unavailable"],
	] as const)("answers 503 when %s cannot be read, and logs no content", async (what, error) => {
		reel(franek, order(franek, [clip(franek, "Kowalski gol.mp4")], AT, "secret note"));
		if (what === "accounts") auth.faults.set("admin", 500);
		else tables.faults.set(`select ${what}`, 500);

		await expectError(await get("footballers"), 503, error);

		expectNoContent();
	});
});

function expectNoContent() {
	const lines = logged.join("\n");
	expect(lines).not.toBe("");
	for (const content of ["secret note", "Kowalski", "Franek", "footballers/", "X-Amz"]) {
		expect(lines).not.toContain(content);
	}
}

describe("GET /api/admin/footballers/:id/orders", () => {
	it("gives that footballer's orders, newest first, with their pictures", async () => {
		const ids = Array.from({ length: 5 }, () => clip(franek));
		const waiting = order(franek, ids, "2026-03-01T10:00:00+00:00", "secret note");
		const ready = order(franek, [ids[1]!, ids[0]!], AT);
		const reelId = reel(franek, ready);
		order(olek, [clip(olek)], AT);

		const orders = await ownOrders(franek.toUpperCase());

		const picture = (id: string) => `/foot-reel-clips/footballers/${franek}/${id}.jpg`;
		expect(
			orders.map((one) => ({
				...one,
				pictures: one.pictures.map(path),
				reel: one.reel && { ...one.reel, picture: path(one.reel.picture) },
			})),
		).toEqual([
			{
				id: waiting,
				createdAt: "2026-03-01T10:00:00+00:00",
				notes: "secret note",
				clipCount: 5,
				pictures: ids.slice(0, 4).map(picture),
				reel: null,
			},
			{
				id: ready,
				createdAt: AT,
				notes: "",
				clipCount: 2,
				pictures: [picture(ids[1]!)],
				reel: {
					id: reelId,
					picture: `/foot-reel-clips/footballers/${franek}/reels/${ready}/${reelId}.jpg`,
				},
			},
		]);
	});

	it("gives the orders of an account that is no longer a footballer's", async () => {
		const orderId = order(franek, [clip(franek)], AT);
		auth.users.get(franek)!.app_metadata.role = "other";

		expect((await ownOrders(franek)).map(({ id }) => id)).toEqual([orderId]);
	});

	it("gives an empty list for an ID without orders and 404 for a malformed one", async () => {
		expect(await ownOrders(crypto.randomUUID())).toEqual([]);
		await expectError(await get("footballers/franek/orders"), 404, "not_found");
	});

	it("refuses a request without a session and a footballer", async () => {
		expect((await get(`footballers/${franek}/orders`, "")).status).toBe(401);
		expect((await get(`footballers/${franek}/orders`, cookies.footballer)).status).toBe(403);
	});

	it.each(["orders", "reels", "bucket"] as const)(
		"answers 503 when %s cannot be read, and logs no content",
		async (what) => {
			const id = clip(franek, "Kowalski gol.mp4");
			order(franek, [id], AT, "secret note");
			if (what === "bucket") env.R2_S3_URL = "not an address";
			else tables.faults.set(`select ${what}`, 500);

			await expectError(await get(`footballers/${franek}/orders`), 503, "storage_unavailable");

			expectNoContent();
		},
	);
});

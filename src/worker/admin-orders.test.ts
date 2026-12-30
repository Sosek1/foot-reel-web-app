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

type Listed = {
	id: string;
	footballer: { id: string; name: string | null };
	clipCount: number;
	createdAt: string;
	picture: string;
	hasReel: boolean;
};

type One = {
	id: string;
	footballer: { id: string; name: string | null };
	createdAt: string;
	notes: string;
	clips: { id: string; name: string | null; picture: string | null }[];
};

describe("GET /api/admin/orders", () => {
	it("lists every footballer's orders, newest first", async () => {
		const first = clip(franek);
		const older = order(franek, [first, clip(franek)], "2026-02-01T10:00:00+00:00", "secret note");
		const theirs = clip(olek);
		const newer = order(olek, [theirs], "2026-03-01T10:00:00+00:00");

		const response = await get("orders");

		expect(response.status).toBe(200);
		const { orders } = (await response.json()) as { orders: Listed[] };
		expect(orders.map((one) => ({ ...one, picture: path(one.picture) }))).toEqual([
			{
				id: newer,
				footballer: { id: olek, name: "Olek" },
				clipCount: 1,
				createdAt: "2026-03-01T10:00:00+00:00",
				hasReel: false,
				picture: `/foot-reel-clips/footballers/${olek}/${theirs}.jpg`,
			},
			{
				id: older,
				footballer: { id: franek, name: "Franek" },
				clipCount: 2,
				createdAt: "2026-02-01T10:00:00+00:00",
				hasReel: false,
				picture: `/foot-reel-clips/footballers/${franek}/${first}.jpg`,
			},
		]);
		expect(new URL(orders[0]!.picture).searchParams.get("X-Amz-Signature")).toBeTruthy();
	});

	const listed = async () => {
		const { orders } = (await (await get("orders")).json()) as { orders: Listed[] };
		return orders.map(({ id, hasReel }) => [id, hasReel]);
	};

	it("says which orders have a reel, and keeps them newest first", async () => {
		const waiting = order(franek, [clip(franek)], "2026-03-01T10:00:00+00:00");
		const done = order(franek, [clip(franek)], "2026-02-01T10:00:00+00:00");
		const theirs = order(olek, [clip(olek)], "2026-01-01T10:00:00+00:00");
		reel(franek, done);

		expect(await listed()).toEqual([
			[waiting, false],
			[done, true],
			[theirs, false],
		]);
	});

	it("lists an order with two reels once, and as waiting after its reel is removed", async () => {
		const id = order(franek, [clip(franek)], "2026-02-01T10:00:00+00:00");
		const reels = [reel(franek, id), reel(franek, id)];
		expect(await listed()).toEqual([[id, true]]);

		tables.reels.splice(1);
		const removed = await app.request(
			`/api/admin/orders/${id}/reel/${reels[0]}`,
			{
				method: "DELETE",
				headers: { cookie: cookies.admin, "content-type": "application/json" },
			},
			env,
		);

		expect(removed.ok).toBe(true);
		expect(await listed()).toEqual([[id, false]]);
	});

	it("counts a reel beyond the first 1000 rows", async () => {
		const many = order(franek, [clip(franek)], "2026-02-01T10:00:00+00:00");
		const last = order(olek, [clip(olek)], "2026-01-01T10:00:00+00:00");
		for (let i = 0; i < 1000; i++) reel(franek, many);
		reel(olek, last);
		tables.reels.at(-1)!.created_at = "2025-01-01T00:00:00+00:00";

		expect(await listed()).toEqual([
			[many, true],
			[last, true],
		]);
	});

	it("gives an empty list", async () => {
		expect(await (await get("orders")).json()).toEqual({ orders: [] });
	});
});

describe("GET /api/admin/orders/:id", () => {
	it("gives the notes and the clips with names, in the stored order", async () => {
		const second = clip(franek, "b.mp4");
		const first = clip(franek, "a.mp4");
		const gone = crypto.randomUUID();
		const id = order(franek, [second, gone, first], "2026-02-01T10:00:00+00:00", "Szybko");

		const response = await get(`orders/${id.toUpperCase()}`);

		expect(response.status).toBe(200);
		const { order: one } = (await response.json()) as { order: One };
		expect({
			...one,
			clips: one.clips.map((c) => ({ ...c, picture: c.picture && path(c.picture) })),
		}).toEqual({
			id,
			footballer: { id: franek, name: "Franek" },
			createdAt: "2026-02-01T10:00:00+00:00",
			notes: "Szybko",
			reel: null,
			clips: [
				{
					id: second,
					name: "b.mp4",
					picture: `/foot-reel-clips/footballers/${franek}/${second}.jpg`,
					note: "",
					noteChangedAt: null,
				},
				{ id: gone, name: null, picture: null, note: "", noteChangedAt: null },
				{
					id: first,
					name: "a.mp4",
					picture: `/foot-reel-clips/footballers/${franek}/${first}.jpg`,
					note: "",
					noteChangedAt: null,
				},
			],
		});
	});

	it("still gives the order of an account that is no longer a footballer", async () => {
		const id = order(franek, [clip(franek)], "2026-02-01T10:00:00+00:00");
		auth.users.get(franek)!.app_metadata.role = "former";

		const { order: one } = (await (await get(`orders/${id}`)).json()) as { order: One };
		const { orders } = (await (await get("orders")).json()) as { orders: Listed[] };

		expect(one.footballer).toEqual({ id: franek, name: null });
		expect(one.clips[0]!.name).toBe("01_06m10s.mp4");
		expect(orders[0]!.footballer).toEqual({ id: franek, name: null });
	});

	it("answers 404 for an unknown and a malformed ID", async () => {
		await expectError(await get(`orders/${crypto.randomUUID()}`), 404, "not_found");
		await expectError(await get("orders/order"), 404, "not_found");
	});
});

describe("GET /api/admin/footballers/:id/clips/:clipId/download", () => {
	const download = (owner: string, id: string) =>
		get(`footballers/${owner}/clips/${id}/download`);

	async function link(name: string) {
		const id = clip(franek, name);
		const response = await download(franek, id.toUpperCase());
		expect(response.status).toBe(200);
		const { url } = (await response.json()) as { url: string };
		expect(path(url)).toBe(`/foot-reel-clips/footballers/${franek}/${id}.mp4`);
		expect(url).not.toContain("+");
		expect(new URL(url).searchParams.get("X-Amz-Signature")).toBeTruthy();
		return new URL(url).searchParams.get("response-content-disposition");
	}

	it.each([
		["Łąka i żółć.mp4", "%C5%81%C4%85ka%20i%20%C5%BC%C3%B3%C5%82%C4%87.mp4"],
		[`a "b" 'c' (d) *e*: f+g.mp4`, "a%20%22b%22%20%27c%27%20%28d%29%20%2Ae%2A%3A%20f%2Bg.mp4"],
		["lone\ud800.mp4", "lone%EF%BF%BD.mp4"],
	])("signs a link that saves %j under its name", async (name, encoded) => {
		expect(await link(name)).toBe(`attachment; filename="clip.mp4"; filename*=UTF-8''${encoded}`);
	});

	it("answers 404 without a row, without a file and for another footballer's clip", async () => {
		const gone = clip(franek);
		r2.objects.delete(`footballers/${franek}/${gone}.mp4`);

		await expectError(await download(franek, gone), 404, "not_found");
		await expectError(await download(franek, crypto.randomUUID()), 404, "not_found");
		await expectError(await download(franek, clip(olek)), 404, "not_found");
		await expectError(await download(franek, "clip"), 404, "not_found");
	});
});

describe("the new routes", () => {
	const routes = () => {
		const id = clip(franek, "Kowalski gol.mp4");
		const orderId = order(franek, [id], "2026-02-01T10:00:00+00:00", "secret note");
		return {
			list: "orders",
			one: `orders/${orderId}`,
			download: `footballers/${franek}/clips/${id}/download`,
		};
	};

	it("refuse a request without a session and a footballer", async () => {
		for (const route of Object.values(routes())) {
			expect((await get(route, "")).status).toBe(401);
			expect((await get(route, cookies.footballer)).status).toBe(403);
		}
	});

	it.each([
		["list", "orders", "storage_unavailable"],
		["list", "reels", "storage_unavailable"],
		["list", "accounts", "auth_unavailable"],
		["one", "orders", "storage_unavailable"],
		["one", "clips", "storage_unavailable"],
		["one", "accounts", "auth_unavailable"],
		["download", "clips", "storage_unavailable"],
		["download", "bucket", "storage_unavailable"],
	] as const)("%s answers 503 when %s cannot be read, and logs no content", async (route, what, error) => {
		const all = routes();
		if (what === "accounts") auth.faults.set("admin", 500);
		else if (what === "bucket") r2.faults.set("head", "error");
		else tables.faults.set(`select ${what}`, 500);

		await expectError(await get(all[route]), 503, error);

		const lines = logged.join("\n");
		expect(lines).not.toBe("");
		for (const content of ["secret note", "Kowalski", "Franek", "footballers/", "X-Amz"]) {
			expect(lines).not.toContain(content);
		}
	});
});

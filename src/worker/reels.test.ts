import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeAuth, FAKE_SECRET_KEY, type FakeAuth } from "../../test/fake-auth.ts";
import { createFakeR2, type FakeR2 } from "../../test/fake-r2.ts";
import { createFakeTables, type FakeTables } from "../../test/fake-tables.ts";
import app from "./index.ts";

const MAX_SIZE = 100 * 1024 * 1024;

let auth: FakeAuth;
let r2: FakeR2;
let tables: FakeTables;
let env: Env;
let franek: string;
let olek: string;
let cookies: { admin: string; franek: string; olek: string };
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
		franek: await logIn("franek@example.com"),
		olek: await logIn("olek@example.com"),
	};
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

function call(method: string, path: string, body?: unknown, cookie = cookies.admin) {
	return app.request(
		`/api/${path}`,
		{
			method,
			headers: { "content-type": "application/json", cookie },
			body: body === undefined ? undefined : JSON.stringify(body),
		},
		env,
	);
}

function order(owner: string, createdAt = "2026-02-01T10:00:00+00:00") {
	const id = crypto.randomUUID();
	const clip = crypto.randomUUID();
	tables.orders.push({
		id,
		footballer_id: owner,
		clip_ids: [clip],
		notes: "secret note",
		created_at: createdAt,
	});
	return id;
}

const base = (orderId: string) => `admin/orders/${orderId}/reel`;
const fileKey = (owner: string, orderId: string, reelId: string) =>
	`footballers/${owner}/reels/${orderId}/${reelId}.mp4`;
const pictureOf = (key: string) => key.replace(/mp4$/, "jpg");

const prepare = (orderId: string, body: unknown = { name: "Kowalski.mp4", size: 5 }) =>
	call("POST", `${base(orderId)}/uploads`, body);
const confirm = (orderId: string, reelId: string, body: unknown = { name: "Kowalski.mp4" }) =>
	call("PUT", `${base(orderId)}/${reelId}`, body);
const takeBack = (orderId: string, reelId: string) =>
	call("DELETE", `${base(orderId)}/uploads/${reelId}`);
const remove = (orderId: string, reelId: string) => call("DELETE", `${base(orderId)}/${reelId}`);
const adminLink = (orderId: string, reelId: string) =>
	call("GET", `${base(orderId)}/${reelId}/link`);
const ownLink = (orderId: string, cookie = cookies.franek) =>
	call("GET", `orders/${orderId}/reel/link`, undefined, cookie);
const ownDownload = (orderId: string, cookie = cookies.franek) =>
	call("GET", `orders/${orderId}/reel/download`, undefined, cookie);

/** Puts the file and its picture where the signed links point. */
function arrive(owner: string, orderId: string, reelId: string, size = 5) {
	const key = fileKey(owner, orderId, reelId);
	r2.objects.set(key, size);
	r2.objects.set(pictureOf(key), 1);
}

/** A reel that went the whole way. */
async function sent(owner: string, orderId: string) {
	const { id } = (await (await prepare(orderId)).json()) as { id: string };
	arrive(owner, orderId, id);
	expect((await confirm(orderId, id)).status).toBe(200);
	return id;
}

const path = (link: string) => new URL(link).pathname.replace("/foot-reel-clips/", "");

async function adminReel(orderId: string) {
	const response = await call("GET", `admin/orders/${orderId}`);
	expect(response.status).toBe(200);
	const { order: one } = (await response.json()) as {
		order: { reel: { id: string; picture: string } | null };
	};
	return one.reel;
}

async function listed(cookie = cookies.franek) {
	const response = await call("GET", "orders", undefined, cookie);
	expect(response.status).toBe(200);
	const { orders } = (await response.json()) as {
		orders: { id: string; reel: { id: string; picture: string } | null }[];
	};
	return Object.fromEntries(orders.map(({ id, reel }) => [id, reel?.id ?? null]));
}

async function playing(orderId: string) {
	const response = await ownLink(orderId);
	if (response.status === 404) return null;
	expect(response.status).toBe(200);
	const { url } = (await response.json()) as { url: string };
	return path(url).split("/").pop()!.replace(".mp4", "");
}

async function expectError(response: Response, status: number, error: string) {
	expect(response.status).toBe(status);
	expect(await response.json()).toEqual({ error });
}

const rowIds = () => tables.reels.map(({ id }) => id);

describe("the way of a reel", () => {
	it("is prepared, uploaded, confirmed and then given to both sides", async () => {
		const orderId = order(franek);

		const prepared = await prepare(orderId.toUpperCase());
		expect(prepared.status).toBe(201);
		const { id, url, pictureUrl } = (await prepared.json()) as Record<string, string>;
		expect(path(url!)).toBe(fileKey(franek, orderId, id!));
		expect(path(pictureUrl!)).toBe(pictureOf(fileKey(franek, orderId, id!)));
		expect(tables.reels).toEqual([]);

		arrive(franek, orderId, id!, 1234);
		const confirmed = await confirm(orderId, id!.toUpperCase());
		expect(confirmed.status).toBe(200);
		const reel = { id, name: "Kowalski.mp4", size: 1234, createdAt: expect.any(String) };
		expect(await confirmed.json()).toEqual({ reel });

		const one = await adminReel(orderId);
		expect(one).toEqual({ ...reel, picture: expect.any(String) });
		expect(path(one!.picture)).toBe(pictureOf(fileKey(franek, orderId, id!)));
		expect(await listed()).toEqual({ [orderId]: id });
		const { orders } = (await (await call("GET", "orders", undefined, cookies.franek)).json()) as {
			orders: { reel: { picture: string } }[];
		};
		expect(path(orders[0]!.reel.picture)).toBe(pictureOf(fileKey(franek, orderId, id!)));
		expect(await playing(orderId.toUpperCase())).toBe(id);
		const { url: watch } = (await (await adminLink(orderId, id!)).json()) as { url: string };
		expect(path(watch)).toBe(fileKey(franek, orderId, id!));
	});

	it("says null for an order without one, also in the answer to sending it", async () => {
		const orderId = order(franek);
		expect(await adminReel(orderId)).toBeNull();
		expect(await listed()).toEqual({ [orderId]: null });
		await sent(franek, orderId);

		const again = await call(
			"PUT",
			`orders/${orderId}`,
			{ clipIds: [tables.orders[0]!.clip_ids[0]], notes: "" },
			cookies.franek,
		);

		expect(((await again.json()) as { order: { reel: unknown } }).order.reel).toBeNull();
	});
});

describe("whose reel it is", () => {
	it("gives another footballer nothing", async () => {
		const orderId = order(franek);
		await sent(franek, orderId);
		const theirs = order(olek);

		await expectError(await ownLink(orderId, cookies.olek), 404, "not_found");
		expect(await listed(cookies.olek)).toEqual({ [theirs]: null });
	});

	it.each([
		["another footballer's order", () => olek],
		["another order of the same footballer", () => franek],
	])("cannot be handled through %s", async (_, owner) => {
		const orderId = order(franek);
		const otherId = order(owner());
		const { id } = (await (await prepare(orderId)).json()) as { id: string };
		arrive(franek, orderId, id);

		await expectError(await confirm(otherId, id), 409, "not_uploaded");
		expect(tables.reels).toEqual([]);

		await confirm(orderId, id);
		await expectError(await confirm(otherId, id), 404, "not_found");
		await expectError(await adminLink(otherId, id), 404, "not_found");
		await expectError(await takeBack(otherId, id), 404, "not_found");
		expect((await remove(otherId, id)).status).toBe(204);
		expect(rowIds()).toEqual([id]);
		expect(r2.objects.has(fileKey(franek, orderId, id))).toBe(true);
	});
});

describe("saving one's own reel", () => {
	type Download = { id: string; url: string; name: string; size: number };
	const saved = async (orderId: string) => (await (await ownDownload(orderId)).json()) as Download;
	const disposition = (url: string) => new URL(url).searchParams.get("response-content-disposition");

	it("gives the owner the newest reel under a neutral name, with its size", async () => {
		const orderId = order(franek);
		await sent(franek, orderId);
		const newest = await sent(franek, orderId);

		const response = await ownDownload(orderId);
		expect(response.status).toBe(200);
		const body = await response.text();
		const { id, url, name, size } = JSON.parse(body) as Download;

		expect({ id, name, size }).toEqual({ id: newest, name: "rolka-2026-02-01.mp4", size: 5 });
		expect(path(url)).toBe(fileKey(franek, orderId, newest));
		expect(disposition(url)).toBe(
			`attachment; filename="rolka-2026-02-01.mp4"; filename*=UTF-8''rolka-2026-02-01.mp4`,
		);
		expect(decodeURIComponent(body)).not.toContain("Kowalski");
	});

	it.each([
		["summer", "2026-07-31T22:30:00+00:00", "rolka-2026-08-01.mp4"],
		["winter", "2026-01-31T23:30:00+00:00", "rolka-2026-02-01.mp4"],
	])("names the day in Poland, in %s time", async (_, createdAt, name) => {
		const orderId = order(franek, createdAt);
		await sent(franek, orderId);
		expect((await saved(orderId)).name).toBe(name);
	});

	it("gives another footballer nothing", async () => {
		const orderId = order(franek);
		await sent(franek, orderId);
		await expectError(await ownDownload(orderId, cookies.olek), 404, "not_found");
	});

	it("says there is nothing when the file is not in the bucket", async () => {
		const orderId = order(franek);
		const id = await sent(franek, orderId);
		r2.objects.delete(fileKey(franek, orderId, id));
		await expectError(await ownDownload(orderId), 404, "not_found");
	});
});

describe("refusals", () => {
	const routes = (orderId: string, reelId: string) =>
		[
			["POST", `${base(orderId)}/uploads`, { name: "a.mp4", size: 5 }],
			["DELETE", `${base(orderId)}/uploads/${reelId}`],
			["PUT", `${base(orderId)}/${reelId}`, { name: "a.mp4" }],
			["GET", `${base(orderId)}/${reelId}/link`],
			["DELETE", `${base(orderId)}/${reelId}`],
		] as const;

	it("need the right role", async () => {
		const orderId = order(franek);
		for (const [method, route, body] of routes(orderId, crypto.randomUUID())) {
			expect((await call(method, route, body, "")).status).toBe(401);
			expect((await call(method, route, body, cookies.franek)).status).toBe(403);
		}
		for (const own of [`orders/${orderId}/reel/link`, `orders/${orderId}/reel/download`]) {
			expect((await call("GET", own, undefined, "")).status).toBe(401);
			expect((await call("GET", own, undefined, cookies.admin)).status).toBe(403);
		}
	});

	it("answer 404 for unknown and malformed IDs", async () => {
		const orderId = order(franek);
		for (const [method, route, body] of routes(crypto.randomUUID(), crypto.randomUUID())) {
			await expectError(await call(method, route, body), 404, "not_found");
		}
		for (const [method, route, body] of routes("order", crypto.randomUUID())) {
			await expectError(await call(method, route, body), 404, "not_found");
		}
		for (const [method, route, body] of routes(orderId, "reel").slice(1)) {
			await expectError(await call(method, route, body), 404, "not_found");
		}
		await expectError(await ownLink(crypto.randomUUID()), 404, "not_found");
		await expectError(await ownLink("order"), 404, "not_found");
		await expectError(await ownLink(orderId), 404, "not_found");
		for (const id of [crypto.randomUUID(), "order", orderId]) {
			await expectError(await ownDownload(id), 404, "not_found");
		}
		await expectError(await adminLink(orderId, crypto.randomUUID()), 404, "not_found");
	});

	it.each([
		[{ name: "a.mov", size: 5 }],
		[{ name: `${"a".repeat(252)}.mp4`, size: 5 }],
		[{ name: "a.mp4", size: 0 }],
		[{ name: "a.mp4", size: 1.5 }],
		[{ name: "a.mp4", size: MAX_SIZE + 1 }],
		[{ name: "a.mp4" }],
		[{ size: 5 }],
		[null],
	])("do not prepare %j", async (body) => {
		await expectError(await prepare(order(franek), body), 400, "invalid_input");
	});

	it("do not confirm without a right name", async () => {
		const orderId = order(franek);
		await expectError(
			await confirm(orderId, crypto.randomUUID(), { name: "a.mov" }),
			400,
			"invalid_input",
		);
	});

	it("accept exactly 100 MiB, and delete a file one byte larger", async () => {
		const orderId = order(franek);
		expect((await prepare(orderId, { name: "A.MP4", size: MAX_SIZE })).status).toBe(201);
		const whole = crypto.randomUUID();
		arrive(franek, orderId, whole, MAX_SIZE);
		expect((await confirm(orderId, whole)).status).toBe(200);

		const large = crypto.randomUUID();
		arrive(franek, orderId, large, MAX_SIZE + 1);
		await expectError(await confirm(orderId, large), 422, "file_rejected");

		expect(r2.objects.has(fileKey(franek, orderId, large))).toBe(false);
		expect(r2.objects.has(pictureOf(fileKey(franek, orderId, large)))).toBe(false);
		expect(rowIds()).toEqual([whole]);
	});

	it.each([
		["prepare", "select orders"],
		["takeBack", "select orders"],
		["takeBack", "select reels"],
		["takeBack", "delete reels"],
		["takeBack", "delete"],
		["confirm", "select orders"],
		["confirm", "select reels"],
		["confirm", "insert reels"],
		["confirm", "head"],
		["adminLink", "select orders"],
		["adminLink", "select reels"],
		["remove", "select orders"],
		["remove", "select reels"],
		["remove", "delete reels"],
		["remove", "delete"],
		["ownLink", "select orders"],
		["ownLink", "select reels"],
		["ownDownload", "select orders"],
		["ownDownload", "select reels"],
		["ownDownload", "head"],
		["list", "select reels"],
		["one", "select reels"],
	] as const)("%s answers 503 when %s fails, and logs no content", async (route, what) => {
		const orderId = order(franek);
		const old = await sent(franek, orderId);
		const fresh = crypto.randomUUID();
		arrive(franek, orderId, fresh);
		const routes = {
			prepare: () => prepare(orderId),
			takeBack: () => takeBack(orderId, fresh),
			confirm: () => confirm(orderId, fresh),
			adminLink: () => adminLink(orderId, old),
			remove: () => remove(orderId, old),
			ownLink: () => ownLink(orderId),
			ownDownload: () => ownDownload(orderId),
			list: () => call("GET", "orders", undefined, cookies.franek),
			one: () => call("GET", `admin/orders/${orderId}`),
		};
		if (what === "head" || what === "delete") r2.faults.set(what, "error");
		else tables.faults.set(what, 500);

		await expectError(await routes[route](), 503, "storage_unavailable");

		const lines = logged.join("\n");
		expect(lines).not.toBe("");
		for (const content of ["secret note", "Kowalski", "Franek", "footballers/", "X-Amz", "rolka-"]) {
			expect(lines).not.toContain(content);
		}
	});
});

describe("repeating and replacing", () => {
	it("gives the same reel when confirmed again", async () => {
		const orderId = order(franek);
		const id = await sent(franek, orderId);

		const again = await confirm(orderId, id);

		expect(again.status).toBe(200);
		expect(((await again.json()) as { reel: { id: string } }).reel.id).toBe(id);
		expect(rowIds()).toEqual([id]);
	});

	it.each(["replacement", "removal"])("changes nothing when repeated after a %s", async (what) => {
		const orderId = order(franek);
		const old = await sent(franek, orderId);
		if (what === "removal") await remove(orderId, old);
		else await sent(franek, orderId);
		const before = { rows: rowIds(), objects: [...r2.objects] };

		await expectError(await confirm(orderId, old), 409, "not_uploaded");

		expect({ rows: rowIds(), objects: [...r2.objects] }).toEqual(before);
	});

	it("shows only the new reel and deletes the old one", async () => {
		const orderId = order(franek);
		const old = await sent(franek, orderId);
		const fresh = await sent(franek, orderId);

		expect(rowIds()).toEqual([fresh]);
		expect(r2.objects.has(fileKey(franek, orderId, old))).toBe(false);
		expect(r2.objects.has(pictureOf(fileKey(franek, orderId, old)))).toBe(false);
		expect(await playing(orderId)).toBe(fresh);
		expect((await adminReel(orderId))!.id).toBe(fresh);
		expect(await listed()).toEqual({ [orderId]: fresh });
	});

	it("shows the new reel although the old one could not be deleted", async () => {
		const orderId = order(franek);
		const old = await sent(franek, orderId);
		r2.faults.set(`delete ${fileKey(franek, orderId, old)}`, "error");

		const fresh = await sent(franek, orderId);

		expect(rowIds()).toEqual([old, fresh]);
		expect(await playing(orderId)).toBe(fresh);
		expect((await adminReel(orderId))!.id).toBe(fresh);
		expect(await listed()).toEqual({ [orderId]: fresh });
		expect(((await (await ownDownload(orderId)).json()) as { id: string }).id).toBe(fresh);
	});

	/** The bucket answers the second look for this file as told. */
	function secondHead(key: string, answer: () => Promise<null>) {
		const { head } = r2.binding;
		let looks = 0;
		env.CLIPS = {
			...r2.binding,
			head: (asked: string) => (asked === key && ++looks === 2 ? answer() : head(asked)),
		} as unknown as R2Bucket;
	}

	it("keeps the old reel when the new file is taken back during the confirmation", async () => {
		const orderId = order(franek);
		const old = await sent(franek, orderId);
		const fresh = crypto.randomUUID();
		arrive(franek, orderId, fresh);
		secondHead(fileKey(franek, orderId, fresh), async () => null);

		await expectError(await confirm(orderId, fresh), 409, "not_uploaded");

		expect(rowIds()).toEqual([old]);
		expect(r2.objects.has(fileKey(franek, orderId, old))).toBe(true);
	});

	it("cleans nothing up when the second look fails, and a repeat finishes", async () => {
		const orderId = order(franek);
		const old = await sent(franek, orderId);
		const fresh = crypto.randomUUID();
		arrive(franek, orderId, fresh);
		secondHead(fileKey(franek, orderId, fresh), () => Promise.reject(new Error("down")));

		await expectError(await confirm(orderId, fresh), 503, "storage_unavailable");
		expect(rowIds()).toEqual([old, fresh]);

		expect((await confirm(orderId, fresh)).status).toBe(200);
		expect(rowIds()).toEqual([fresh]);
	});
});

describe("removing", () => {
	/** Two rows: the older one's cleanup failed. */
	async function leftover() {
		const orderId = order(franek);
		const old = await sent(franek, orderId);
		r2.faults.set(`delete ${fileKey(franek, orderId, old)}`, "error");
		const fresh = await sent(franek, orderId);
		r2.faults.clear();
		return { orderId, old, fresh };
	}

	it("brings no older reel back", async () => {
		const { orderId, fresh } = await leftover();

		expect((await remove(orderId, fresh)).status).toBe(204);

		expect(rowIds()).toEqual([]);
		expect([...r2.objects.keys()]).toEqual([]);
		expect(await playing(orderId)).toBeNull();
		expect(await listed()).toEqual({ [orderId]: null });
		expect((await remove(orderId, fresh)).status).toBe(204);
	});

	it("leaves a newer reel", async () => {
		const { orderId, old, fresh } = await leftover();

		expect((await remove(orderId, old)).status).toBe(204);

		expect(rowIds()).toEqual([fresh]);
	});

	it.each(["old", "fresh"] as const)(
		"never shows the older one when the %s file cannot be deleted, and repeating finishes",
		async (which) => {
			const reels = await leftover();
			const { orderId, fresh } = reels;
			r2.faults.set(`delete ${fileKey(franek, orderId, reels[which])}`, "error");

			await expectError(await remove(orderId, fresh), 503, "storage_unavailable");
			expect(await playing(orderId)).toBe(fresh);

			r2.faults.clear();
			expect((await remove(orderId, fresh)).status).toBe(204);
			expect(rowIds()).toEqual([]);
			expect([...r2.objects.keys()]).toEqual([]);
		},
	);
});

describe("taking back", () => {
	it("deletes an unconfirmed file and its picture", async () => {
		const orderId = order(franek);
		const id = crypto.randomUUID();
		arrive(franek, orderId, id);

		expect((await takeBack(orderId, id)).status).toBe(204);

		expect([...r2.objects.keys()]).toEqual([]);
	});

	it("leaves a confirmed reel alone", async () => {
		const orderId = order(franek);
		const id = await sent(franek, orderId);

		await expectError(await takeBack(orderId, id), 409, "in_use");

		expect(rowIds()).toEqual([id]);
		expect(r2.objects.has(fileKey(franek, orderId, id))).toBe(true);
	});
});

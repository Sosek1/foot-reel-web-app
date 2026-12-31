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
function clip(owner = footballer, name?: string) {
	const id = uuid();
	tables.rows.push({
		id,
		footballer_id: owner,
		original_name: name ?? `${id}.mp4`,
		size_bytes: 1,
		sha256: id,
		batch_id: "11111111-1111-4111-8111-111111111111",
		created_at: "2026-01-01T00:00:00+00:00",
		removed_at: null,
	});
	r2.objects.set(`footballers/${owner}/${id}.mp4`, 1);
	r2.objects.set(`footballers/${owner}/${id}.jpg`, 1);
	return id;
}

const remove = (id: string, cookie?: string) =>
	call("PUT", `/api/clips/${id}/removed`, undefined, cookie);
const restore = (id: string, cookie?: string) =>
	call("DELETE", `/api/clips/${id}/removed`, undefined, cookie);

type Own = {
	id: string;
	marked: boolean;
	watched: boolean;
	inReel: boolean;
	note: string;
	url: string;
	picture: string;
};

async function lists(cookie?: string) {
	const response = await call("GET", "/api/clips", undefined, cookie);
	expect(response.status).toBe(200);
	return (await response.json()) as { clips: Own[]; removed: Own[] };
}

const removedAt = (id: string) => tables.rows.find((row) => row.id === id)!.removed_at;

function order(clipIds: string[]) {
	const id = uuid();
	tables.orders.push({
		id,
		footballer_id: footballer,
		clip_ids: clipIds,
		notes: "uwagi",
		created_at: "2026-02-01T00:00:00+00:00",
	});
	return id;
}

const send = (id: string, clipIds: string[]) =>
	call("PUT", `/api/orders/${id}`, { clipIds, notes: "" });

const admin = (method: string, path: string) =>
	call(method, `/api/admin/${path}`, undefined, cookies.admin);

async function adminJson(path: string) {
	const response = await admin("GET", path);
	expect(response.status).toBe(200);
	// Each answer signs its links anew: only where they point has to stay.
	return JSON.parse((await response.text()).replace(/\?X-Amz[^"]*/g, "")) as unknown;
}

async function expectError(response: Response, status: number, error: string) {
	expect(response.status).toBe(status);
	expect(await response.json()).toEqual({ error });
}

describe("removing a clip and undoing it", () => {
	it("removes and restores, answers 204 again, and keeps the first date", async () => {
		const id = clip();

		expect((await remove(id)).status).toBe(204);
		const first = removedAt(id);
		expect(Date.parse(first!)).not.toBeNaN();
		tables.rows[0]!.removed_at = "2026-01-05T00:00:00+00:00";
		expect((await remove(id.toUpperCase())).status).toBe(204);
		expect(removedAt(id)).toBe("2026-01-05T00:00:00+00:00");

		expect((await restore(id)).status).toBe(204);
		expect((await restore(id)).status).toBe(204);
		expect(removedAt(id)).toBeNull();
	});

	it("answers 404 for another footballer's clip, a clip that is not there and a bad ID", async () => {
		const theirs = clip(other);
		for (const id of [theirs, uuid(), "clip"]) {
			await expectError(await remove(id), 404, "not_found");
			await expectError(await restore(id), 404, "not_found");
		}
		expect(removedAt(theirs)).toBeNull();
	});

	it.each(["select", "update"] as const)("answers 503 when %s fails", async (operation) => {
		const id = clip();
		tables.faults.set(`${operation} clips`, 500);
		await expectError(await remove(id), 503, "storage_unavailable");
		expect(removedAt(id)).toBeNull();
	});

	it("is closed to strangers and administrators", async () => {
		const id = clip();
		await expectError(await remove(id, ""), 401, "unauthenticated");
		await expectError(await restore(id, cookies.admin), 403, "no_access");
		expect(tables.requests).toEqual([]);
	});
});

describe("the footballer's list", () => {
	it("gives a removed clip only in `removed`, with all it had, and in its old place after undo", async () => {
		const first = clip(footballer, "1.mp4");
		const id = clip(footballer, "2.mp4");
		const last = clip(footballer, "3.mp4");
		const at = { footballer_id: footballer, clip_id: id, created_at: "2026-01-02T00:00:00Z" };
		tables.marks.push(at);
		tables.views.push(at);
		tables.notes.push({ ...at, note: "gol", updated_at: at.created_at });
		order([id]);

		await remove(id);

		const after = await lists();
		expect(after.clips.map((one) => one.id)).toEqual([first, last]);
		expect(after.removed).toEqual([
			expect.objectContaining({ id, marked: true, watched: true, inReel: true, note: "gol" }),
		]);
		expect(after.removed[0]!.url).toContain(`${id}.mp4`);
		expect(after.removed[0]!.picture).toContain(`${id}.jpg`);

		await restore(id);

		const back = await lists();
		expect(back.removed).toEqual([]);
		expect(back.clips.map((one) => one.id)).toEqual([first, id, last]);
		expect(back.clips[1]).toMatchObject({ marked: true, watched: true, inReel: true, note: "gol" });
	});

	it("still takes a bookmark, a view and a note of a removed clip", async () => {
		const id = clip();
		await remove(id);

		expect((await call("PUT", `/api/clips/${id}/mark`)).status).toBe(204);
		expect((await call("PUT", `/api/clips/${id}/view`)).status).toBe(204);
		expect((await call("PUT", `/api/clips/${id}/note`, { note: "gol" })).status).toBe(204);
	});
});

describe("orders and removed clips", () => {
	it("refuses a new order with a removed clip", async () => {
		const id = clip();
		await remove(id);

		await expectError(await send(uuid(), [clip(), id]), 409, "clips_gone");
		expect(tables.orders).toEqual([]);
	});

	it("still answers the repeat of a stored order after one of its clips was removed", async () => {
		const id = clip();
		const orderId = uuid();
		expect((await send(orderId, [id])).status).toBe(200);
		await remove(id);

		expect((await send(orderId, [id])).status).toBe(200);
	});

	it("changes nothing in the administrator's order, footballer's orders, download or preview", async () => {
		const id = clip(footballer, "gol.mp4");
		tables.notes.push({
			footballer_id: footballer,
			clip_id: id,
			note: "gol",
			updated_at: "2026-01-02T00:00:00Z",
		});
		const orderId = order([id, clip()]);
		const before = [await adminJson(`orders/${orderId}`), await adminJson(`footballers/${footballer}/orders`)];
		const download = `footballers/${footballer}/clips/${id}/download`;
		const link = await adminJson(download);
		const watch = `footballers/${footballer}/clips/${id}/link`;
		const watched = await adminJson(watch);

		await remove(id);

		expect([await adminJson(`orders/${orderId}`), await adminJson(`footballers/${footballer}/orders`)]).toEqual(before);
		expect(await adminJson(download)).toEqual(link);
		expect(await adminJson(watch)).toEqual(watched);
		expect(JSON.stringify(before)).toContain("gol.mp4");
	});
});

describe("the administrator's pool", () => {
	it("says when each clip was removed", async () => {
		const kept = clip(footballer, "1.mp4");
		const gone = clip(footballer, "2.mp4");
		await remove(gone);

		const { clips } = (await adminJson(`footballers/${footballer}/clips`)) as {
			clips: { id: string; removedAt: string | null }[];
		};

		expect(clips.map(({ id, removedAt }) => [id, removedAt])).toEqual([
			[kept, null],
			[gone, removedAt(gone)],
		]);
	});

	it("deletes a removed clip for good, unless it is in an order", async () => {
		const free = clip();
		const ordered = clip();
		order([ordered]);
		await remove(free);
		await remove(ordered);

		expect((await admin("DELETE", `footballers/${footballer}/clips/${free}`)).status).toBe(204);
		await expectError(
			await admin("DELETE", `footballers/${footballer}/clips/${ordered}`),
			409,
			"ordered",
		);
		expect(tables.rows.map((row) => row.id)).toEqual([ordered]);
	});
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeAuth, FAKE_SECRET_KEY, type FakeAuth } from "../../test/fake-auth.ts";
import { createFakeR2, type FakeR2 } from "../../test/fake-r2.ts";
import { createFakeTables, type FakeTables } from "../../test/fake-tables.ts";
import app from "./index.ts";

let auth: FakeAuth;
let r2: FakeR2;
let tables: FakeTables;
let env: Env;

/** Long enough for the Worker's own 10-second limit to act. */
const SLOW = { timeout: 15_000 };

beforeEach(() => {
	auth = createFakeAuth();
	auth.addUser({
		email: "footballer@example.com",
		password: "footballer-password",
		app_metadata: { role: "footballer", name: "Franek" },
	});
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
		const { host, pathname } = new URL(request.url);
		if (host === "r2.test") return r2.fetch(request);
		return (pathname.startsWith("/rest/") ? tables : auth).fetch(request);
	});
	vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

async function check() {
	const login = await app.request(
		"/api/login",
		{
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ email: "footballer@example.com", password: "footballer-password" }),
		},
		env,
	);
	const cookie = login.headers
		.getSetCookie()
		.map((line) => line.split(";")[0])
		.join("; ");
	return app.request(
		"/api/storage-check",
		{ method: "POST", headers: { "content-type": "application/json", cookie } },
		env,
	);
}

/** The check's object was deleted, whatever happened after it was sent. */
function expectCleanedUp() {
	expect(r2.calls.some(({ operation }) => operation === "delete")).toBe(true);
	expect([...r2.objects.keys()]).toEqual([]);
}

async function expectFailed(failed: string) {
	const response = await check();
	expect(response.status).toBe(503);
	expect(await response.json()).toEqual({ error: "storage_unavailable", failed });
}

describe("POST /api/storage-check", () => {
	it("passes, stores nothing and returns no data", async () => {
		const response = await check();

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status: "ok" });
		expect(r2.calls[0]).toEqual({
			operation: "upload",
			key: expect.stringMatching(/^checks\/[0-9a-f-]{36}\.mp4$/),
		});
		expectCleanedUp();
		expect(tables.rows).toEqual([]);
		expect(tables.marks).toEqual([]);
		expect(tables.views).toEqual([]);
		expect(tables.orders).toEqual([]);
		expect(tables.reels).toEqual([]);
		expect(tables.notes).toEqual([]);
		expect(tables.requests.map(({ table, operation }) => `${operation} ${table}`)).toEqual([
			"select clips",
			"insert clips",
			"delete clips",
			"update clips",
			"update clips",
			"select clip_marks",
			"insert clip_marks",
			"delete clip_marks",
			"select clip_views",
			"insert clip_views",
			"select orders",
			"insert orders",
			"update orders",
			"select reels",
			"insert reels",
			"delete reels",
			"select clip_notes",
			"insert clip_notes",
			"delete clip_notes",
		]);
	});

	it("refuses a request without a session and touches nothing", async () => {
		const response = await app.request(
			"/api/storage-check",
			{ method: "POST", headers: { "content-type": "application/json" } },
			env,
		);

		expect(response.status).toBe(401);
		expect(r2.calls).toEqual([]);
		expect(tables.requests).toEqual([]);
	});

	it("names the keys when the signed upload is refused", async () => {
		env.R2_ACCESS_KEY_ID = "another-key";
		await expectFailed("r2_keys");
		expectCleanedUp();
	});

	it("names the keys when the address is not one", async () => {
		env.R2_S3_URL = "not an address";
		await expectFailed("r2_keys");
	});

	it("names the bucket when the binding does not find the object", async () => {
		const elsewhere = createFakeR2();
		env.CLIPS = elsewhere.binding as unknown as R2Bucket;
		await expectFailed("r2_bucket");
		expect(elsewhere.calls.map(({ operation }) => operation)).toEqual(["head", "delete"]);
	});

	it.each(["head", "delete"] as const)("names the bucket when %s fails", async (operation) => {
		r2.faults.set(operation, "error");
		await expectFailed("r2_bucket");
		expect(r2.calls.some((call) => call.operation === "delete")).toBe(true);
	});

	it("gives up on a bucket that never answers", SLOW, async () => {
		r2.faults.set("head", "hang");
		await expectFailed("r2_bucket");
		expectCleanedUp();
	});

	it.each(["select", "insert", "delete"] as const)(
		"names the table when %s is refused",
		async (operation) => {
			tables.faults.set(`${operation} clips`, "denied");
			await expectFailed("clips_table");
			expectCleanedUp();
		},
	);

	it("names the table when it does not answer", async () => {
		tables.faults.set("select", "network");
		await expectFailed("clips_table");
		expectCleanedUp();
	});

	it.each([
		["marks_table", "select clip_marks"],
		["marks_table", "insert clip_marks"],
		["marks_table", "delete clip_marks"],
		["views_table", "select clip_views"],
		["views_table", "insert clip_views"],
		["orders_table", "select orders"],
		["orders_table", "insert orders"],
		["reels_table", "select reels"],
		["reels_table", "insert reels"],
		["reels_table", "delete reels"],
		["notes_table", "select clip_notes"],
		["notes_table", "insert clip_notes"],
		["notes_table", "delete clip_notes"],
	] as const)("names %s when %s is refused", async (failed, fault) => {
		tables.faults.set(fault, "denied");
		await expectFailed(failed);
		expectCleanedUp();
	});

	it("downloads under a name before it deletes the object", async () => {
		expect((await check()).status).toBe(200);
		expect(r2.calls.map(({ operation }) => operation)).toEqual([
			"upload",
			"head",
			"download",
			"delete",
		]);
	});

	it.each([
		["no_header", "header"],
		["refused", "403"],
	] as const)("names r2_download for %s, and logs which", async (fault, reason) => {
		r2.faults.set("download", fault);

		await expectFailed("r2_download");

		expectCleanedUp();
		const lines = vi.mocked(console.error).mock.calls.map((parts) => parts.join(" "));
		expect(lines).toEqual([expect.stringContaining(reason)]);
		expect(lines[0]).not.toMatch(/X-Amz|checks\/|http/);
	});

	it.each(["select clip_views", "insert clip_views"] as const)(
		"names views_table when there is no table for %s",
		async (fault) => {
			tables.faults.set(fault, 404);
			await expectFailed("views_table");
		},
	);

	it("names reels_table when there is no such table", async () => {
		tables.faults.set("select reels", 404);
		await expectFailed("reels_table");
	});

	it("names notes_table when there is no such table", async () => {
		tables.faults.set("select clip_notes", 404);
		await expectFailed("notes_table");
	});

	it.each(["denied", 404, 500] as const)(
		"names clips_removal when the column cannot be written: %s",
		async (fault) => {
			tables.faults.set("update clips", fault);
			await expectFailed("clips_removal");
		},
	);

	it("names clips_removal when a clip's name can be changed", async () => {
		// A grant that should not be there: every update goes through.
		tables.faults.set("update clips", 200);
		await expectFailed("clips_removal");
	});

	it("names orders_table when an order could be updated", async () => {
		// The fake's answer to an allowed update: nothing matched, nothing refused.
		tables.faults.set("update orders", 200);
		await expectFailed("orders_table");
	});
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeAuth, FAKE_SECRET_KEY, type FakeAuth, type FakeUser } from "../../test/fake-auth.ts";
import { createFakeTables, type FakeTables } from "../../test/fake-tables.ts";
import { generatePassword } from "./accounts/password.ts";
import app from "./index.ts";

const env = {
	SUPABASE_URL: "http://fake.test",
	SUPABASE_SECRET_KEY: FAKE_SECRET_KEY,
	COMMIT_SHA: "test",
} as unknown as Env;

/** Long enough for the Worker's own 10-second limit to act. */
const SLOW = { timeout: 15_000 };
const PASSWORD = /^[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}$/;

let fake: FakeAuth;
let tables: FakeTables;
let admin: FakeUser;
let footballer: FakeUser;

beforeEach(() => {
	fake = createFakeAuth();
	admin = fake.addUser({
		email: "admin@example.com",
		password: "admin-password",
		app_metadata: { role: "admin", name: "Ala" },
	});
	footballer = fake.addUser({
		email: "zenek@example.com",
		password: "zenek-password",
		app_metadata: { role: "footballer", name: "Zenek" },
	});
	// The list of footballers counts what is in the tables.
	tables = createFakeTables((id) => fake.users.has(id));
	vi.stubGlobal("fetch", (input: RequestInfo, init?: RequestInit) => {
		const request = new Request(input, init);
		const { pathname } = new URL(request.url);
		return (pathname.startsWith("/rest/") ? tables : fake).fetch(request);
	});
});

afterEach(() => {
	vi.unstubAllGlobals();
});

async function logIn(email: string, password: string) {
	const response = await app.request(
		"/api/login",
		{
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ email, password }),
		},
		env,
	);
	return response.headers
		.getSetCookie()
		.map((line) => line.split(";")[0])
		.join("; ");
}

const asAdmin = () => logIn(admin.email, admin.password);

const call = (cookie: string, method: string, path: string, body?: unknown) =>
	app.request(
		`/api/admin/footballers${path}`,
		{
			method,
			headers: { cookie, "content-type": "application/json" },
			body: body === undefined ? undefined : JSON.stringify(body),
		},
		env,
	);

const adminCalls = () => fake.requests.filter((sent) => sent.path.includes("/admin/"));

const ROUTES = [
	["GET", ""],
	["POST", ""],
	["POST", "/00000000-0000-4000-8000-000000000000/password"],
] as const;

describe("access", () => {
	it.each(ROUTES)("%s %s is closed without a cookie", async (method, path) => {
		const response = await call("", method, path);

		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: "unauthenticated" });
		expect(adminCalls()).toEqual([]);
	});

	it.each(ROUTES)("%s %s is closed to a footballer", async (method, path) => {
		const response = await call(await logIn(footballer.email, footballer.password), method, path);

		expect(response.status).toBe(403);
		expect(await response.json()).toEqual({ error: "no_access" });
		expect(adminCalls()).toEqual([]);
	});
});

describe("GET /api/admin/footballers", () => {
	it("lists only footballers, in Polish order", async () => {
		for (const name of ["Łukasz", "Adam", "Marek"]) {
			fake.addUser({
				email: `${name}@example.com`,
				password: "x",
				app_metadata: { role: "footballer", name },
			});
		}
		fake.addUser({ email: "norole@example.com", password: "x" });

		const response = await call(await asAdmin(), "GET", "");
		const body = (await response.json()) as { footballers: { name: string }[] };

		expect(response.status).toBe(200);
		expect(response.headers.get("cache-control")).toContain("no-store");
		expect(body.footballers.map(({ name }) => name)).toEqual(["Adam", "Łukasz", "Marek", "Zenek"]);
		expect(Object.keys(body.footballers[0] ?? {})).toEqual([
			"id",
			"name",
			"email",
			"waiting",
			"reels",
			"clips",
		]);
	});

	it("goes through every page", async () => {
		for (let index = 0; index < 1200; index++) {
			fake.addUser({
				email: `p${index}@example.com`,
				password: "x",
				app_metadata: { role: "footballer", name: `P${index}` },
			});
		}

		const response = await call(await asAdmin(), "GET", "");
		const body = (await response.json()) as { footballers: unknown[] };

		expect(body.footballers).toHaveLength(1201);
	});
});

describe("POST /api/admin/footballers", () => {
	it("creates a footballer who can log in with the password shown", async () => {
		const cookie = await asAdmin();

		const response = await call(cookie, "POST", "", {
			name: "  Jan Kowalski ",
			email: " Jan@Example.com ",
			role: "admin",
		});
		const body = (await response.json()) as {
			footballer: { id: string; name: string; email: string };
			password: string;
		};

		expect(response.status).toBe(201);
		expect(response.headers.get("cache-control")).toContain("no-store");
		expect(body.footballer).toEqual({
			id: expect.any(String),
			name: "Jan Kowalski",
			email: "jan@example.com",
		});
		expect(body.password).toMatch(PASSWORD);
		expect(fake.users.get(body.footballer.id)?.app_metadata.role).toBe("footballer");
		expect(await logIn("jan@example.com", body.password)).toContain("foot-reel-session");
		const list = await (await call(cookie, "GET", "")).text();
		expect(list).not.toContain(body.password);
	});

	it.each([
		{},
		{ name: "Jan" },
		{ email: "jan@example.com" },
		{ name: "   ", email: "jan@example.com" },
		{ name: "a".repeat(81), email: "jan@example.com" },
		{ name: "Jan", email: "not-an-address" },
		null,
	])("answers 400 for %j", async (input) => {
		const response = await call(await asAdmin(), "POST", "", input);

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: "invalid_input" });
	});

	it.each(["zenek@example.com", "ADMIN@example.com"])("answers 409 for %s", async (email) => {
		const response = await call(await asAdmin(), "POST", "", { name: "Jan", email });

		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({ error: "email_taken" });
	});
});

describe("POST /api/admin/footballers/:id/password", () => {
	it("replaces the password", async () => {
		const response = await call(await asAdmin(), "POST", `/${footballer.id}/password`);
		const { password } = (await response.json()) as { password: string };

		expect(response.status).toBe(200);
		expect(response.headers.get("cache-control")).toContain("no-store");
		expect(password).toMatch(PASSWORD);
		expect(await logIn(footballer.email, "zenek-password")).toBe("");
		expect(await logIn(footballer.email, password)).toContain("foot-reel-session");
	});

	it("never changes an administrator's password", async () => {
		const response = await call(await asAdmin(), "POST", `/${admin.id}/password`);

		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: "not_found" });
		expect(admin.password).toBe("admin-password");
	});

	it.each(["00000000-0000-4000-8000-000000000000", "not-an-id"])(
		"answers 404 for %s",
		async (id) => {
			const response = await call(await asAdmin(), "POST", `/${id}/password`);

			expect(response.status).toBe(404);
			expect(await response.json()).toEqual({ error: "not_found" });
		},
	);
});

describe("when Supabase cannot help", () => {
	const operations = () =>
		[
			["GET", "", undefined],
			["POST", "", { name: "Jan", email: "jan@example.com" }],
			["POST", `/${footballer.id}/password`, undefined],
		] as const;

	it.each([429, 502, "network", "bad_key"] as const)("every operation answers 503 on %s", async (fault) => {
		const cookie = await asAdmin();
		fake.faults.set("admin", fault);

		for (const [method, path, body] of operations()) {
			const response = await call(cookie, method, path, body);

			expect(response.status).toBe(503);
			expect(await response.json()).toEqual({ error: "auth_unavailable" });
		}
	});

	it.each([0, 1, 2])("operation %i answers 503 within 11 seconds of silence", SLOW, async (index) => {
		const cookie = await asAdmin();
		fake.faults.set("admin", "hang");
		const [method, path, body] = operations()[index]!;
		const started = Date.now();

		const response = await call(cookie, method, path, body);

		expect(response.status).toBe(503);
		expect(Date.now() - started).toBeLessThan(11_000);
	});
});

describe("generatePassword", () => {
	it("draws 12 characters without look-alikes, differently each time", () => {
		const passwords = Array.from({ length: 200 }, generatePassword);

		for (const password of passwords) expect(password).toMatch(PASSWORD);
		expect(new Set(passwords).size).toBe(200);
		expect(new Set(passwords.join("").replaceAll("-", "")).size).toBe(31);
	});
});

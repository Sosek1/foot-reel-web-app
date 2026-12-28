import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeAuth, FAKE_SECRET_KEY, type FakeAuth } from "../../test/fake-auth.ts";
import { requireUser } from "./auth/guard.ts";
import app from "./index.ts";

const env = {
	SUPABASE_URL: "http://fake.test",
	SUPABASE_SECRET_KEY: FAKE_SECRET_KEY,
	COMMIT_SHA: "test",
} as unknown as Env;

/** Long enough for the Worker's own 5-second limit to act. */
const SLOW = { timeout: 10_000 };

let fake: FakeAuth;

beforeEach(() => {
	fake = createFakeAuth();
	fake.addUser({
		email: "footballer@example.com",
		password: "footballer-password",
		app_metadata: { role: "footballer", name: "Franek" },
	});
	fake.addUser({
		email: "admin@example.com",
		password: "admin-password",
		app_metadata: { role: "admin", name: "Ala" },
	});
	vi.stubGlobal("fetch", (input: RequestInfo, init?: RequestInit) =>
		fake.fetch(new Request(input, init)),
	);
});

afterEach(() => {
	vi.unstubAllGlobals();
});

const request = (path: string, init?: RequestInit) => app.request(path, init, env);

const login = (email: string, password: string, headers: Record<string, string> = {}) =>
	request("/api/login", {
		method: "POST",
		headers: { "content-type": "application/json", ...headers },
		body: JSON.stringify({ email, password }),
	});

/** The `Cookie` header a browser would send after these responses. */
const cookieOf = (response: Response) =>
	response.headers
		.getSetCookie()
		.filter((line) => !/Max-Age=0/i.test(line))
		.map((line) => line.split(";")[0])
		.join("; ");

const clearsCookie = (response: Response) =>
	response.headers
		.getSetCookie()
		.some((line) => line.startsWith("foot-reel-session") && /Max-Age=0/i.test(line));

async function loggedIn(email = "footballer@example.com", password = "footballer-password") {
	return cookieOf(await login(email, password));
}

/** A session whose access token has already run out, so the next request must refresh it. */
async function expired() {
	fake.settings.accessTokenTtl = -10;
	const cookie = await loggedIn();
	fake.settings.accessTokenTtl = 3600;
	return cookie;
}

const base64url = (text: string) =>
	btoa(text).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

const me = (cookie: string) => request("/api/me", { headers: { cookie } });

describe("POST /api/login", () => {
	it("answers with the user and sets a protected cookie", async () => {
		const response = await login("  Footballer@Example.com ", "footballer-password");

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			id: expect.any(String),
			email: "footballer@example.com",
			name: "Franek",
			role: "footballer",
		});
		expect(response.headers.get("cache-control")).toContain("no-store");
		const cookies = response.headers.getSetCookie();
		expect(cookies.length).toBeGreaterThan(0);
		for (const line of cookies) {
			expect(line).toMatch(/^foot-reel-session(\.\d+)?=/);
			expect(line).toMatch(/HttpOnly/i);
			expect(line).toMatch(/Secure/i);
			expect(line).toMatch(/SameSite=Lax/i);
			expect(line).toMatch(/Path=\//i);
		}
	});

	it("puts no token in any response body", async () => {
		const response = await login("footballer@example.com", "footballer-password");
		const bodies = [await response.text(), await (await me(cookieOf(response))).text()];

		for (const body of bodies) expect(body).not.toMatch(/eyJ|token/);
	});

	it("tells Supabase the caller's address", async () => {
		await login("footballer@example.com", "footballer-password", {
			"CF-Connecting-IP": "203.0.113.7",
		});

		expect(fake.requests[0]?.headers.get("sb-forwarded-for")).toBe("203.0.113.7");
	});

	it.each([
		["a wrong password", "footballer@example.com"],
		["an unknown e-mail", "nobody@example.com"],
	])("answers 401 for %s", async (_, email) => {
		const response = await login(email, "wrong");

		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: "invalid_credentials" });
		expect(response.headers.getSetCookie()).toEqual([]);
	});

	it.each(["not json", "{}", '{"email":"a@b.pl"}', '{"email":"  ","password":"x"}', "null"])(
		"answers 400 for the body %s",
		async (body) => {
			const response = await request("/api/login", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body,
			});

			expect(response.status).toBe(400);
			expect(await response.json()).toEqual({ error: "invalid_input" });
		},
	);

	it("answers 403 and sets no cookie for an account without a role", async () => {
		fake.addUser({ email: "new@example.com", password: "new-password" });

		const response = await login("new@example.com", "new-password");

		expect(response.status).toBe(403);
		expect(await response.json()).toEqual({ error: "no_access" });
		expect(response.headers.getSetCookie()).toEqual([]);
	});

	it("answers 429 when Supabase limits the attempts", async () => {
		fake.faults.set("login", 429);

		const response = await login("footballer@example.com", "footballer-password");

		expect(response.status).toBe(429);
		expect(await response.json()).toEqual({ error: "too_many_attempts" });
	});

	it.each([503, "network", "hang", "bad_key"] as const)(
		"answers 503 within 6 seconds and sets no cookie when Supabase answers %s",
		SLOW,
		async (fault) => {
			fake.faults.set("login", fault);
			const started = Date.now();

			const response = await login("footballer@example.com", "footballer-password");

			expect(response.status).toBe(503);
			expect(await response.json()).toEqual({ error: "auth_unavailable" });
			expect(response.headers.getSetCookie()).toEqual([]);
			expect(Date.now() - started).toBeLessThan(6000);
		},
	);

	it("refuses a form sent from another site", async () => {
		const response = await request("/api/login", {
			method: "POST",
			headers: {
				"content-type": "application/x-www-form-urlencoded",
				origin: "https://elsewhere.example",
			},
			body: "email=a&password=b",
		});

		expect(response.status).toBe(403);
	});
});

describe("GET /api/me", () => {
	it("answers with the logged-in user", async () => {
		const response = await me(await loggedIn());

		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({ role: "footballer", name: "Franek" });
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("answers 401 without a cookie", async () => {
		const response = await request("/api/me");

		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: "unauthenticated" });
	});

	it("renews an expired token and writes the new cookie", async () => {
		const cookie = await expired();

		const response = await me(cookie);

		expect(response.status).toBe(200);
		expect(cookieOf(response)).toContain("foot-reel-session");
		expect(cookieOf(response)).not.toBe(cookie);
	});

	it.each([
		["a 429", 429],
		["a 5xx", 502],
		["a network failure", "network"],
		["no answer", "hang"],
		["a refused secret key", "bad_key"],
	] as const)(
		"answers 503 and leaves the cookie alone when the refresh gets %s",
		SLOW,
		async (_, fault) => {
			const cookie = await expired();
			fake.faults.set("refresh", fault);
			const started = Date.now();

			const response = await me(cookie);

			expect(response.status).toBe(503);
			expect(await response.json()).toEqual({ error: "auth_unavailable" });
			expect(response.headers.getSetCookie()).toEqual([]);
			expect(Date.now() - started).toBeLessThan(6000);
		},
	);

	it("logs why Supabase was unavailable, without the token or the address", async () => {
		const cookie = await expired();
		fake.faults.set("refresh", "bad_key");
		const log = vi.spyOn(console, "error").mockImplementation(() => {});

		await me(cookie);

		expect(log).toHaveBeenCalledWith("Supabase Auth failed: session", "AuthApiError", 401, undefined);
		expect(JSON.stringify(log.mock.calls)).not.toMatch(/eyJ|footballer@example\.com/);
		log.mockRestore();
	});

	it("answers 401 and clears the cookie when the refresh is refused", async () => {
		const cookie = await expired();
		fake.settings.refuseRefresh = true;

		const response = await me(cookie);

		expect(response.status).toBe(401);
		expect(clearsCookie(response)).toBe(true);
	});

	const session = (accessToken: string) =>
		"foot-reel-session=base64-" +
		base64url(
			JSON.stringify({
				access_token: accessToken,
				refresh_token: "x",
				token_type: "bearer",
				expires_at: Math.floor(Date.now() / 1000) + 3600,
				user: { id: "x" },
			}),
		);

	it("answers 401 and clears a malformed token", async () => {
		const response = await me(session("not-a-token"));

		expect(response.status).toBe(401);
		expect(clearsCookie(response)).toBe(true);
	});

	it("answers 401 and clears a token that /auth/v1/user refuses", async () => {
		const part = (value: object) => base64url(JSON.stringify(value));
		const token = [
			part({ alg: "ES256", kid: "someone-else" }),
			part({ sub: "x", exp: Math.floor(Date.now() / 1000) + 3600 }),
			"c2lnbmF0dXJl",
		].join(".");

		const response = await me(session(token));

		expect(fake.requests.map((sent) => sent.path)).toContain("/auth/v1/user");
		expect(response.status).toBe(401);
		expect(clearsCookie(response)).toBe(true);
	});

	it("answers 401 and clears a cookie that holds nothing readable", async () => {
		const response = await me("foot-reel-session=base64-%%%");

		expect(response.status).toBe(401);
		expect(clearsCookie(response)).toBe(true);
	});

	it.each([
		["only in user_metadata", { app_metadata: {}, user_metadata: { role: "admin" } }],
		["unknown", { app_metadata: { role: "coach" } }],
	])("answers 403 when the role is %s", async (_, metadata) => {
		const user = fake.addUser({
			email: "x@example.com",
			password: "x-password",
			app_metadata: { role: "footballer" },
		});
		fake.settings.accessTokenTtl = -10;
		const cookie = await loggedIn("x@example.com", "x-password");
		fake.settings.accessTokenTtl = 3600;
		// The refresh issues a token that carries the changed account.
		Object.assign(user, metadata);

		const response = await me(cookie);
		const again = await login("x@example.com", "x-password");

		expect(response.status).toBe(403);
		expect(await response.json()).toEqual({ error: "no_access" });
		expect(again.status).toBe(403);
	});

	it("uses the e-mail when the account has no name", async () => {
		fake.addUser({
			email: "x@example.com",
			password: "x-password",
			app_metadata: { role: "footballer" },
		});

		const response = await me(await loggedIn("x@example.com", "x-password"));

		expect(await response.json()).toMatchObject({ name: "x@example.com" });
	});
});

describe("requireUser", () => {
	const guarded = new Hono<{ Bindings: Env }>().get("/admin", requireUser("admin"), (c) =>
		c.json({ id: c.get("user").id }),
	);

	it.each([
		["a footballer", "footballer@example.com", "footballer-password", 403],
		["an administrator", "admin@example.com", "admin-password", 200],
	])("answers %s with the right status", async (_, email, password, status) => {
		const cookie = await loggedIn(email, password);

		const response = await guarded.request("/admin", { headers: { cookie } }, env);

		expect(response.status).toBe(status);
	});

	it("answers 401 without a cookie", async () => {
		expect((await guarded.request("/admin", {}, env)).status).toBe(401);
	});
});

describe("POST /api/logout", () => {
	const logout = (cookie: string) =>
		request("/api/logout", {
			method: "POST",
			headers: { cookie, "content-type": "application/json" },
		});

	it("ends the session and clears the cookie", async () => {
		const cookie = await loggedIn();

		const response = await logout(cookie);

		expect(response.status).toBe(204);
		expect(clearsCookie(response)).toBe(true);
		expect(fake.requests.at(-1)?.path).toBe("/auth/v1/logout?scope=local");
	});

	it("clears the cookie even without one", async () => {
		const response = await logout("");

		expect(response.status).toBe(204);
		expect(clearsCookie(response)).toBe(true);
	});

	it("clears every chunk of the cookie", async () => {
		const response = await logout("foot-reel-session.0=a; foot-reel-session.1=b");

		const cleared = response.headers.getSetCookie().map((line) => line.split("=")[0]);
		expect(cleared).toEqual(
			expect.arrayContaining(["foot-reel-session", "foot-reel-session.0", "foot-reel-session.1"]),
		);
	});

	it("clears the cookie even when Supabase does not answer", SLOW, async () => {
		const cookie = await loggedIn();
		fake.faults.set("logout", "hang");

		const response = await logout(cookie);

		expect(response.status).toBe(204);
		expect(clearsCookie(response)).toBe(true);
	});
});

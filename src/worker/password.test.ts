// `POST /api/password` through the whole Worker, against the fake Auth.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeAuth, FAKE_SECRET_KEY, type FakeAuth, type FakeUser } from "../../test/fake-auth.ts";
import app from "./index.ts";

const env = {
	SUPABASE_URL: "http://fake.test",
	SUPABASE_SECRET_KEY: FAKE_SECRET_KEY,
	COMMIT_SHA: "test",
} as unknown as Env;

/** Long enough for the Worker's own 5-second limit to act. */
const SLOW = { timeout: 15_000 };

const EMAIL = "footballer@example.com";
const OLD = "footballer-password";
const NEW = "a-brand-new-password";

let fake: FakeAuth;
let footballer: FakeUser;
/** Runs after each answer of the fake, so a test can change it between two calls. */
let afterAnswer: (request: Request) => void;

beforeEach(() => {
	fake = createFakeAuth();
	footballer = fake.addUser({
		email: EMAIL,
		password: OLD,
		app_metadata: { role: "footballer", name: "Franek" },
	});
	fake.addUser({
		email: "admin@example.com",
		password: "admin-password",
		app_metadata: { role: "admin", name: "Ala" },
	});
	afterAnswer = () => {};
	vi.stubGlobal("fetch", async (input: RequestInfo, init?: RequestInit) => {
		const request = new Request(input, init);
		const response = await fake.fetch(request.clone());
		afterAnswer(request);
		return response;
	});
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const post = (path: string, body: unknown, cookie = "") =>
	app.request(
		path,
		{
			method: "POST",
			headers: { "content-type": "application/json", cookie },
			body: typeof body === "string" ? body : JSON.stringify(body),
		},
		env,
	);

const change = (cookie: string, currentPassword: unknown = OLD, newPassword: unknown = NEW) =>
	post("/api/password", { currentPassword, newPassword }, cookie);

const login = (password: string, email = EMAIL) => post("/api/login", { email, password });

/** What a browser holds after a response, starting from the `Cookie` header it had sent. */
function browser(response: Response, before = "") {
	const jar = new Map<string, string>();
	for (const pair of before.split("; ").filter(Boolean)) {
		const at = pair.indexOf("=");
		jar.set(pair.slice(0, at), pair.slice(at + 1));
	}
	for (const line of response.headers.getSetCookie()) {
		const [pair = ""] = line.split(";");
		const at = pair.indexOf("=");
		const name = pair.slice(0, at);
		if (/Max-Age=0/i.test(line)) jar.delete(name);
		else jar.set(name, pair.slice(at + 1));
	}
	return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}

const loggedIn = async (password = OLD, email = EMAIL) =>
	browser(await login(password, email));

async function expired() {
	fake.settings.accessTokenTtl = -10;
	const cookie = await loggedIn();
	fake.settings.accessTokenTtl = 3600;
	return cookie;
}

const me = (cookie: string) => app.request("/api/me", { headers: { cookie } }, env);

/** The next request made as if the access token had run out, so it must use the refresh token. */
function refreshes(cookie: string) {
	const stored = JSON.parse(
		atob(
			cookie
				.split("; ")
				.map((pair) => pair.slice(pair.indexOf("=") + 1))
				.join("")
				.replace("base64-", "")
				.replaceAll("-", "+")
				.replaceAll("_", "/"),
		),
	) as { expires_at: number };
	// Not 0, which the library reads as "never expires".
	stored.expires_at = 1;
	const value = btoa(JSON.stringify(stored))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replaceAll("=", "");
	return me(`foot-reel-session=base64-${value}`);
}

async function expectAnswer(response: Response, status: number, error: string) {
	expect(response.status).toBe(status);
	expect(await response.json()).toEqual({ error });
	expect(response.headers.get("cache-control")).toContain("no-store");
}

async function expectUnchanged(response: Response, status: number, error: string) {
	await expectAnswer(response, status, error);
	expect(footballer.password).toBe(OLD);
}

describe("POST /api/password", () => {
	it("changes the password and keeps the same browser logged in, also after a refresh", async () => {
		const cookie = await loggedIn();

		const response = await change(cookie);
		const after = browser(response, cookie);

		expect(response.status).toBe(204);
		expect(response.headers.get("cache-control")).toContain("no-store");
		expect((await login(OLD)).status).toBe(401);
		expect((await login(NEW)).status).toBe(200);
		expect((await me(after)).status).toBe(200);
		expect((await refreshes(after)).status).toBe(200);
		expect(fake.requests.at(-1)?.path).toContain("grant_type=refresh_token");
	});

	it("ends the footballer's other sessions", async () => {
		const other = await expired();
		const cookie = await loggedIn();

		await change(cookie);

		expect((await me(other)).status).toBe(401);
	});

	it("works with an expired access token", async () => {
		const cookie = await expired();

		const response = await change(cookie);
		const after = browser(response, cookie);

		expect(response.status).toBe(204);
		expect((await me(after)).status).toBe(200);
		expect((await refreshes(after)).status).toBe(200);
	});

	it.each([
		["secure password change and a session older than 24 hours", "secureChange"],
		["a required current password", "requireCurrent"],
	] as const)("works with %s", async (_, setting) => {
		const cookie = await loggedIn();
		fake.ageSessions(25 * 60 * 60 * 1000);
		fake.settings[setting] = true;

		const response = await change(cookie);

		expect(response.status).toBe(204);
		expect(footballer.password).toBe(NEW);
	});

	it("answers 422 to a wrong current password and leaves the session working", async () => {
		const cookie = await expired();

		const response = await change(cookie, "not-the-password");

		await expectUnchanged(response, 422, "wrong_password");
		const after = browser(response, cookie);
		expect((await me(after)).status).toBe(200);
		expect((await refreshes(after)).status).toBe(200);
	});

	it.each([
		["a fresh", loggedIn],
		["an expired", expired],
	])(
		"answers unclear to a lost answer and then succeeds, with %s access token",
		SLOW,
		async (_, start) => {
			const cookie = await start();
			fake.faults.set("user", "lost");
			const started = Date.now();

			const lost = await change(cookie);

			expect(Date.now() - started).toBeLessThan(7000);
			await expectAnswer(lost, 503, "unclear");
			expect(footballer.password).toBe(NEW);
			const after = browser(lost, cookie);
			expect((await me(after)).status).toBe(200);

			fake.faults.clear();
			expect((await change(after)).status).toBe(204);
		},
	);

	it("succeeds on a repeat sent with the cookie from before the change", SLOW, async () => {
		const cookie = await loggedIn();
		fake.faults.set("user", "lost");
		await change(cookie);
		fake.faults.clear();

		const response = await change(cookie);

		expect(response.status).toBe(204);
		expect((await refreshes(browser(response, cookie))).status).toBe(200);
	});

	it("answers 401 without a session, before looking at the input", async () => {
		await expectUnchanged(await post("/api/password", "not json"), 401, "unauthenticated");
	});

	it("answers 403 to an administrator and changes nothing", async () => {
		const cookie = await loggedIn("admin-password", "admin@example.com");

		await expectAnswer(await change(cookie, "admin-password"), 403, "no_access");
		expect((await login("admin-password", "admin@example.com")).status).toBe(200);
	});

	it.each(["not json", "null", "{}", { currentPassword: OLD }, { currentPassword: OLD, newPassword: 12345678 }, { currentPassword: "", newPassword: NEW }])(
		"answers 400 to the body %j",
		async (body) => {
			const response = await post("/api/password", body, await loggedIn());

			await expectUnchanged(response, 400, "invalid_input");
		},
	);

	it.each([
		["password_too_short", "ąęółśż1"],
		["password_too_long", `${"ą".repeat(36)}a`],
		["same_password", OLD],
	])("answers 422 %s without asking Supabase to change anything", async (error, password) => {
		const response = await change(await loggedIn(), OLD, password);

		await expectUnchanged(response, 422, error);
		expect(fake.requests.filter((sent) => sent.method === "PUT")).toEqual([]);
	});

	it.each(["ąęółśż12", "ą".repeat(36)])("accepts %s, at the limit", async (password) => {
		expect((await change(await loggedIn(), OLD, password)).status).toBe(204);
	});

	it("passes on that Supabase finds the password too weak", async () => {
		fake.settings.minPasswordLength = 30;

		await expectUnchanged(await change(await loggedIn()), 422, "weak_password");
	});

	it.each([
		["login", 429, 429, "too_many_attempts"],
		["login", 503, 503, "auth_unavailable"],
		["login", "network", 503, "auth_unavailable"],
		["login", "hang", 503, "auth_unavailable"],
		["user", 429, 429, "too_many_attempts"],
		["user", 500, 503, "unclear"],
		["user", "network", 503, "unclear"],
		["user", "bad_key", 503, "unclear"],
		["user", 400, 503, "auth_unavailable"],
		["refresh", 503, 503, "auth_unavailable"],
		["refresh", "hang", 503, "auth_unavailable"],
	] as const)("with %s answering %s gives %s %s", SLOW, async (target, fault, status, error) => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const cookie = await expired();
		fake.faults.set(target, fault);

		const response = await change(cookie);

		await expectUnchanged(response, status, error);
		fake.faults.clear();
		// Whatever happened, the browser is left with a session that works.
		expect((await me(browser(response, cookie))).status).toBe(200);
	});

	it.each([
		[429, 429, "too_many_attempts"],
		[503, 503, "auth_unavailable"],
	] as const)(
		"with the try of the new password answering %s gives %s %s",
		async (fault, status, error) => {
			vi.spyOn(console, "error").mockImplementation(() => {});
			const cookie = await loggedIn();
			afterAnswer = (request) => {
				if (request.url.includes("grant_type=password")) fake.faults.set("login", fault);
			};

			await expectUnchanged(await change(cookie, "not-the-password"), status, error);
		},
	);

	it("refuses the old password after an administrator has set a new one, and logs no secret", async () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const cookie = await loggedIn();
		footballer.password = "set-by-the-administrator";
		fake.endSessions(footballer.id);

		const response = await change(cookie);
		// Also a path that logs.
		fake.faults.set("user", 500);
		await change(await loggedIn("set-by-the-administrator"), "set-by-the-administrator");

		await expectAnswer(response, 422, "wrong_password");
		expect(footballer.password).toBe("set-by-the-administrator");
		expect(log).toHaveBeenCalled();
		const logged = JSON.stringify(log.mock.calls);
		for (const secret of [EMAIL, OLD, NEW, "set-by-the-administrator", "eyJ"]) {
			expect(logged).not.toContain(secret);
		}
	});

	const names = (response: Response) =>
		response.headers.getSetCookie().map((line) => line.split("=")[0]);

	it("sets each cookie name once", async () => {
		const response = await change(await expired());

		expect(names(response).length).toBeGreaterThan(0);
		expect(new Set(names(response)).size).toBe(names(response).length);
	});

	it("leaves only the new session when it grows to two cookies after the refresh", async () => {
		const long = { filler: "x".repeat(1200) };
		footballer.user_metadata = long;
		const cookie = await expired();
		expect(cookie).toContain("foot-reel-session.1=");
		// Short when refreshed, long again when logged in.
		footballer.user_metadata = {};
		afterAnswer = (request) => {
			if (request.url.includes("grant_type=refresh_token")) footballer.user_metadata = long;
		};

		const response = await change(cookie);
		const after = browser(response, cookie);

		expect(response.status).toBe(204);
		expect(after.split("; ").map((pair) => pair.split("=")[0])).toEqual([
			"foot-reel-session.0",
			"foot-reel-session.1",
		]);
		expect(new Set(names(response)).size).toBe(names(response).length);
		expect((await refreshes(after)).status).toBe(200);
	});
});

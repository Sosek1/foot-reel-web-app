// The one place that talks to Supabase about the caller's session and decides what happens to
// the cookie.
import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import type { Context } from "hono";
import { isUnavailable, logUnavailable } from "./errors.ts";
import { checkNewPassword, type NewPasswordError } from "./new-password.ts";
import { TIMED_OUT, withTimeout } from "./timeout.ts";
import { toUser, type User } from "./user.ts";

const COOKIE_NAME = "foot-reel-session";
const COOKIE_OPTIONS = { path: "/", httpOnly: true, secure: true, sameSite: "lax" } as const;
/** Without it the library's own retries hold a request for about 25 seconds. */
const TIME_LIMIT_MS = 5000;

/** Any route's context, whatever variables it carries. */
type AppContext<E extends { Bindings: Env } = { Bindings: Env }> = Context<E>;

export type SessionCheck = User | "unauthenticated" | "no_access" | "auth_unavailable";

export type LoginResult =
	| User
	| "invalid_credentials"
	| "no_access"
	| "too_many_attempts"
	| "auth_unavailable";

export type PasswordResult =
	| "changed"
	| NewPasswordError
	| "unauthenticated"
	| "no_access"
	| "wrong_password"
	| "weak_password"
	| "too_many_attempts"
	| "auth_unavailable"
	/** The change was sent and no clear answer came back. */
	| "unclear";

type PendingCookie = { name: string; value: string; options: object };

type Client = ReturnType<typeof connect>["client"];

const isSessionCookie = (name: string) =>
	name === COOKIE_NAME || name.startsWith(`${COOKIE_NAME}.`);

const requestCookies = <E extends { Bindings: Env }>(c: AppContext<E>) =>
	parseCookieHeader(c.req.header("Cookie") ?? "").map(({ name, value }) => ({
		name,
		value: value ?? "",
	}));

/**
 * A client for one request. Its cookie changes are only collected: nothing reaches the response
 * until `commit` is called, once the outcome is known.
 */
function connect<E extends { Bindings: Env }>(c: AppContext<E>) {
	const cookies: PendingCookie[] = [];
	const headers: Record<string, string> = {};
	const address = c.req.header("CF-Connecting-IP");

	const client = createServerClient(c.env.SUPABASE_URL, c.env.SUPABASE_SECRET_KEY, {
		cookieOptions: { name: COOKIE_NAME, ...COOKIE_OPTIONS },
		cookies: {
			// With the writes so far: the library removes only the pieces of a session it can see.
			getAll: () => {
				const jar = new Map(requestCookies(c).map(({ name, value }) => [name, value]));
				for (const { name, value } of cookies) {
					if (value) jar.set(name, value);
					else jar.delete(name);
				}
				return [...jar].map(([name, value]) => ({ name, value }));
			},
			setAll: (changes, cacheHeaders) => {
				cookies.push(...changes);
				Object.assign(headers, cacheHeaders);
			},
		},
		global: { headers: address ? { "sb-forwarded-for": address } : {} },
	});

	function commit() {
		// One request can store the session more than once. Only the last write of a name counts.
		const last = new Map(cookies.map((cookie) => [cookie.name, cookie]));
		for (const { name, value, options } of last.values()) {
			c.header("Set-Cookie", serializeCookieHeader(name, value, options), { append: true });
		}
		for (const [name, value] of Object.entries(headers)) c.header(name, value);
	}

	return { client, commit };
}

/** Removes the session from the browser, chunks included, whatever the library did. */
export function expireSession<E extends { Bindings: Env }>(c: AppContext<E>) {
	const names = new Set([
		COOKIE_NAME,
		...requestCookies(c)
			.map(({ name }) => name)
			.filter(isSessionCookie),
	]);
	for (const name of names) {
		c.header("Set-Cookie", serializeCookieHeader(name, "", { ...COOKIE_OPTIONS, maxAge: 0 }), {
			append: true,
		});
	}
}

/** Who the cookie says the caller is. Commits nothing; expires a cookie that is of no use. */
async function readSession<E extends { Bindings: Env }>(
	c: AppContext<E>,
	client: Client,
): Promise<SessionCheck> {
	const result = await withTimeout(client.auth.getClaims(), TIME_LIMIT_MS);

	if (result === TIMED_OUT) {
		logUnavailable("session");
		return "auth_unavailable";
	}
	// It says nothing about the session, so it must not log anyone out.
	if (result.error && isUnavailable(result.error)) {
		logUnavailable("session", result.error);
		return "auth_unavailable";
	}
	if (result.error || !result.data) {
		// The library keeps a cookie it cannot use, for example a malformed one.
		if (requestCookies(c).some(({ name }) => isSessionCookie(name))) expireSession(c);
		return "unauthenticated";
	}
	return toUser(result.data.claims) ?? "no_access";
}

export async function checkSession<E extends { Bindings: Env }>(c: AppContext<E>): Promise<SessionCheck> {
	const { client, commit } = connect(c);
	const session = await readSession(c, client);
	if (session !== "unauthenticated" && session !== "auth_unavailable") commit();
	return session;
}

/** One login with a password. A login that succeeds replaces the client's session. */
async function signIn(client: Client, operation: string, email: string, password: string) {
	const result = await withTimeout(
		client.auth.signInWithPassword({ email, password }),
		TIME_LIMIT_MS,
	);

	if (result === TIMED_OUT) {
		logUnavailable(operation);
		return "auth_unavailable";
	}
	const { data, error } = result;
	if (error) {
		if (error.status === 429) return "too_many_attempts";
		if (isUnavailable(error) || (error.status ?? 500) >= 500) {
			logUnavailable(operation, error);
			return "auth_unavailable";
		}
		return "refused";
	}
	return data;
}

export async function logIn<E extends { Bindings: Env }>(c: AppContext<E>, email: string, password: string): Promise<LoginResult> {
	const { client, commit } = connect(c);
	const data = await signIn(client, "login", email, password);
	if (data === "refused") return "invalid_credentials";
	if (typeof data === "string") return data;
	const user = toUser({ ...data.user, sub: data.user.id });
	if (!user) return "no_access";
	commit();
	return user;
}

/**
 * Changes a footballer's own password. The current one is proven by logging in with it, and the
 * change is made in that new session: Supabase ends every other one, so the browser must get it.
 * It works whatever the password switches in Supabase's dashboard say.
 */
export async function changePassword<E extends { Bindings: Env }>(
	c: AppContext<E>,
	current: unknown,
	next: unknown,
): Promise<PasswordResult> {
	const { client, commit } = connect(c);
	const session = await readSession(c, client);
	if (session === "unauthenticated" || session === "auth_unavailable") return session;
	try {
		if (session === "no_access" || session.role !== "footballer") return "no_access";
		return await replacePassword(client, session.email, current, next);
	} finally {
		// On every path: the steps above may have replaced the browser's session.
		commit();
	}
}

async function replacePassword(
	client: Client,
	email: string,
	current: unknown,
	next: unknown,
): Promise<PasswordResult> {
	const passwords = checkNewPassword(current, next);
	if (typeof passwords === "string") return passwords;

	const proven = await signIn(client, "password check", email, passwords.current);
	if (proven === "refused") {
		// If the answer to an earlier try was lost, the "current" password is already the new one.
		const already = await signIn(client, "password check", email, passwords.next);
		if (already === "refused") return "wrong_password";
		return typeof already === "string" ? already : "changed";
	}
	if (typeof proven === "string") return proven;

	const result = await withTimeout(
		client.auth.updateUser({ password: passwords.next, current_password: passwords.current }),
		TIME_LIMIT_MS,
	);
	if (result === TIMED_OUT) {
		logUnavailable("password change");
		return "unclear";
	}
	const { error } = result;
	if (!error) return "changed";
	if (error.code === "weak_password") return "weak_password";
	if (error.code === "same_password") return "changed";
	if (error.status === 429) return "too_many_attempts";
	logUnavailable("password change", error);
	return isUnavailable(error) || (error.status ?? 500) >= 500 ? "unclear" : "auth_unavailable";
}

export async function logOut<E extends { Bindings: Env }>(c: AppContext<E>) {
	const { client } = connect(c);
	// The browser forgets the session even if Supabase does not answer.
	await withTimeout(client.auth.signOut({ scope: "local" }), TIME_LIMIT_MS);
	expireSession(c);
}

// The one place that talks to Supabase about the caller's session and decides what happens to
// the cookie.
import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import type { Context } from "hono";
import { isUnavailable, logUnavailable } from "./errors.ts";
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

type PendingCookie = { name: string; value: string; options: object };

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
			getAll: () => requestCookies(c),
			setAll: (changes, cacheHeaders) => {
				cookies.push(...changes);
				Object.assign(headers, cacheHeaders);
			},
		},
		global: { headers: address ? { "sb-forwarded-for": address } : {} },
	});

	function commit() {
		for (const { name, value, options } of cookies) {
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

export async function checkSession<E extends { Bindings: Env }>(c: AppContext<E>): Promise<SessionCheck> {
	const { client, commit } = connect(c);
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
	commit();
	return toUser(result.data.claims) ?? "no_access";
}

export async function logIn<E extends { Bindings: Env }>(c: AppContext<E>, email: string, password: string): Promise<LoginResult> {
	const { client, commit } = connect(c);
	const result = await withTimeout(
		client.auth.signInWithPassword({ email, password }),
		TIME_LIMIT_MS,
	);

	if (result === TIMED_OUT) {
		logUnavailable("login");
		return "auth_unavailable";
	}
	const { data, error } = result;
	if (error) {
		if (error.status === 429) return "too_many_attempts";
		if (isUnavailable(error) || (error.status ?? 500) >= 500) {
			logUnavailable("login", error);
			return "auth_unavailable";
		}
		return "invalid_credentials";
	}
	const user = toUser({ ...data.user, sub: data.user.id });
	if (!user) return "no_access";
	commit();
	return user;
}

export async function logOut<E extends { Bindings: Env }>(c: AppContext<E>) {
	const { client } = connect(c);
	// The browser forgets the session even if Supabase does not answer.
	await withTimeout(client.auth.signOut({ scope: "local" }), TIME_LIMIT_MS);
	expireSession(c);
}

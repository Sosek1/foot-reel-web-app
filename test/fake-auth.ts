// A stand-in for Supabase Auth: our reading of its API, not Supabase itself.
// Used by the Worker tests and, through fake-auth-server.ts, by `npm run dev`.

export const FAKE_SECRET_KEY = "sb_secret_fake";

export type FakeUser = {
	id: string;
	email: string;
	password: string;
	app_metadata: Record<string, unknown>;
	user_metadata: Record<string, unknown>;
};

export type FaultTarget = "login" | "refresh" | "logout" | "user" | "jwks" | "admin";

/**
 * A number is the status to answer with. "hang" never answers. "lost" does the work and never
 * answers. "bad_key" is the refusal of the secret key by the gateway in front of Auth, which
 * carries no error code.
 */
export type Fault = number | "network" | "hang" | "lost" | "bad_key";

export type RecordedRequest = { method: string; path: string; headers: Headers };

const ALGORITHM = { name: "ECDSA", namedCurve: "P-256" } as const;

const base64url = (bytes: Uint8Array) =>
	btoa(String.fromCharCode(...bytes))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replaceAll("=", "");

const fromBase64url = (text: string) =>
	Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (char) =>
		char.charCodeAt(0),
	);

const encodeJson = (value: unknown) => base64url(new TextEncoder().encode(JSON.stringify(value)));

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			"content-type": "application/json",
			// Without it the client does not read `code` from an error body.
			"x-supabase-api-version": "2024-01-01",
			...headers,
		},
	});
}

const failure = (status: number, code: string) => json({ code, message: code }, status);

export function createFakeAuth() {
	// Unique, because the client caches keys by ID across instances.
	const keyId = crypto.randomUUID();
	const users = new Map<string, FakeUser>();
	/** Refresh token to session. */
	const refreshTokens = new Map<string, { userId: string; sessionId: string }>();
	/** Session ID to the time the session was created, which a refresh keeps. */
	const sessions = new Map<string, number>();
	const faults = new Map<FaultTarget, Fault>();
	const requests: RecordedRequest[] = [];
	const settings = {
		accessTokenTtl: 3600,
		refuseRefresh: false,
		/** The dashboard's "Secure password change". */
		secureChange: false,
		/** The dashboard's "Require current password". */
		requireCurrent: false,
		minPasswordLength: 8,
	};

	const keys = crypto.subtle.generateKey(ALGORITHM, true, ["sign", "verify"]).then((result) => {
		// Narrowed by hand: the Worker types say "a key or a key pair".
		if (!("privateKey" in result)) throw new Error("Expected a key pair");
		return result;
	});

	function addUser(input: {
		email: string;
		password: string;
		app_metadata?: Record<string, unknown>;
		user_metadata?: Record<string, unknown>;
	}) {
		const user: FakeUser = {
			id: crypto.randomUUID(),
			email: input.email.toLowerCase(),
			password: input.password,
			app_metadata: { provider: "email", ...input.app_metadata },
			user_metadata: input.user_metadata ?? {},
		};
		users.set(user.id, user);
		return user;
	}

	function endSessions(userId: string, keep?: string) {
		for (const [token, session] of refreshTokens) {
			if (session.userId === userId && session.sessionId !== keep) {
				refreshTokens.delete(token);
				sessions.delete(session.sessionId);
			}
		}
	}

	/** Makes every session as old as if it had been created that long ago. */
	function ageSessions(milliseconds: number) {
		for (const [sessionId, createdAt] of sessions) sessions.set(sessionId, createdAt - milliseconds);
	}

	const publicUser = (user: FakeUser) => ({
		id: user.id,
		aud: "authenticated",
		role: "authenticated",
		email: user.email,
		app_metadata: user.app_metadata,
		user_metadata: user.user_metadata,
		created_at: "2026-01-01T00:00:00Z",
	});

	async function accessToken(user: FakeUser, sessionId: string, expiresAt: number) {
		const payload = {
			sub: user.id,
			aud: "authenticated",
			role: "authenticated",
			email: user.email,
			session_id: sessionId,
			app_metadata: user.app_metadata,
			user_metadata: user.user_metadata,
			iat: Math.floor(Date.now() / 1000),
			exp: expiresAt,
		};
		const data = `${encodeJson({ alg: "ES256", typ: "JWT", kid: keyId })}.${encodeJson(payload)}`;
		const signature = await crypto.subtle.sign(
			{ name: "ECDSA", hash: "SHA-256" },
			(await keys).privateKey,
			new TextEncoder().encode(data),
		);
		return `${data}.${base64url(new Uint8Array(signature))}`;
	}

	async function newSession(user: FakeUser, sessionId: string = crypto.randomUUID()) {
		const expiresAt = Math.floor(Date.now() / 1000) + settings.accessTokenTtl;
		const refreshToken = crypto.randomUUID();
		if (!sessions.has(sessionId)) sessions.set(sessionId, Date.now());
		refreshTokens.set(refreshToken, { userId: user.id, sessionId });
		return {
			access_token: await accessToken(user, sessionId, expiresAt),
			token_type: "bearer",
			expires_in: settings.accessTokenTtl,
			expires_at: expiresAt,
			refresh_token: refreshToken,
			user: publicUser(user),
		};
	}

	/** The user and session of a genuine, unexpired bearer token, whether the session lives or not. */
	async function tokenHolder(request: Request) {
		const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
		const [header, payload, signature] = token.split(".");
		if (!header || !payload || !signature) return null;
		try {
			const valid = await crypto.subtle.verify(
				{ name: "ECDSA", hash: "SHA-256" },
				(await keys).publicKey,
				fromBase64url(signature),
				new TextEncoder().encode(`${header}.${payload}`),
			);
			if (!valid) return null;
			const claims = JSON.parse(new TextDecoder().decode(fromBase64url(payload))) as {
				sub: string;
				session_id: string;
				exp: number;
			};
			const user = users.get(claims.sub);
			if (!user || claims.exp * 1000 < Date.now()) return null;
			return { user, sessionId: claims.session_id };
		} catch {
			return null;
		}
	}

	/** `PUT /user`, with Supabase's rules in Supabase's order. */
	async function changePassword(request: Request, user: FakeUser, sessionId: string) {
		const body = (await request.json()) as { password?: string; current_password?: string };
		if (!body.password) return json(publicUser(user));
		const createdAt = sessions.get(sessionId) ?? 0;
		if (settings.secureChange && Date.now() - createdAt > 24 * 60 * 60 * 1000) {
			return failure(400, "reauthentication_needed");
		}
		if (settings.requireCurrent) {
			if (!body.current_password) return failure(400, "current_password_required");
			if (body.current_password !== user.password) {
				return failure(400, "current_password_invalid");
			}
		}
		if (body.password === user.password) return failure(422, "same_password");
		if (body.password.length < settings.minPasswordLength) return failure(422, "weak_password");
		user.password = body.password;
		endSessions(user.id, sessionId);
		return json(publicUser(user));
	}

	async function admin(request: Request, url: URL, id: string | undefined) {
		if (request.headers.get("apikey") !== FAKE_SECRET_KEY) return failure(403, "not_admin");

		if (id === undefined && request.method === "GET") {
			const page = Number(url.searchParams.get("page") || 1);
			const perPage = Number(url.searchParams.get("per_page") || 50);
			const all = [...users.values()];
			const last = Math.max(1, Math.ceil(all.length / perPage));
			const link = (to: number, rel: string) =>
				`<${url.pathname}?page=${to}&per_page=${perPage}>; rel="${rel}"`;
			const links = [...(page < last ? [link(page + 1, "next")] : []), link(last, "last")];
			return json(
				{ users: all.slice((page - 1) * perPage, page * perPage).map(publicUser), aud: "" },
				200,
				{ link: links.join(", "), "x-total-count": String(all.length) },
			);
		}

		type Attributes = {
			email?: string;
			password?: string;
			app_metadata?: Record<string, unknown>;
			user_metadata?: Record<string, unknown>;
		};

		if (id === undefined && request.method === "POST") {
			const body = (await request.json()) as Attributes;
			if (!body.email || !body.password) return failure(400, "validation_failed");
			const email = body.email.toLowerCase();
			if ([...users.values()].some((user) => user.email === email)) {
				return failure(422, "email_exists");
			}
			return json(publicUser(addUser({ ...body, email, password: body.password })));
		}

		const user = id === undefined ? undefined : users.get(id);
		if (!user) return failure(404, "user_not_found");
		if (request.method === "GET") return json(publicUser(user));
		if (request.method === "PUT") {
			const body = (await request.json()) as Attributes;
			if (body.password) {
				user.password = body.password;
				endSessions(user.id);
			}
			Object.assign(user.app_metadata, body.app_metadata);
			Object.assign(user.user_metadata, body.user_metadata);
			return json(publicUser(user));
		}
		return failure(404, "not_found");
	}

	function targetOf(url: URL): FaultTarget | null {
		const path = url.pathname.replace(/^\/auth\/v1/, "");
		if (path === "/token") {
			return url.searchParams.get("grant_type") === "password" ? "login" : "refresh";
		}
		if (path === "/logout") return "logout";
		if (path === "/user") return "user";
		if (path === "/.well-known/jwks.json") return "jwks";
		return path.startsWith("/admin/users") ? "admin" : null;
	}

	async function handle(request: Request): Promise<Response> {
		const url = new URL(request.url);
		requests.push({
			method: request.method,
			path: url.pathname + url.search,
			headers: request.headers,
		});

		const target = targetOf(url);
		if (!target) return failure(404, "not_found");

		const fault = faults.get(target);
		if (fault === "network") throw new TypeError("fetch failed");
		if (fault === "hang") return new Promise<Response>(() => {});
		if (fault === "bad_key") {
			return new Response(JSON.stringify({ message: "Invalid API key" }), {
				status: 401,
				headers: { "content-type": "application/json" },
			});
		}
		if (fault === "lost") {
			await respond(request, url, target);
			return new Promise<Response>(() => {});
		}
		if (fault !== undefined) {
			return failure(fault, fault === 429 ? "over_request_rate_limit" : "unexpected_failure");
		}

		return respond(request, url, target);
	}

	async function respond(request: Request, url: URL, target: FaultTarget): Promise<Response> {
		if (target === "jwks") {
			const jwk = await crypto.subtle.exportKey("jwk", (await keys).publicKey);
			return json({ keys: [{ ...jwk, kid: keyId, alg: "ES256", use: "sig" }] });
		}

		if (target === "login") {
			const body = (await request.json()) as { email?: string; password?: string };
			const user = [...users.values()].find(
				(candidate) => candidate.email === body.email?.toLowerCase(),
			);
			if (!user || user.password !== body.password) return failure(400, "invalid_credentials");
			return json(await newSession(user));
		}

		if (target === "refresh") {
			const body = (await request.json()) as { refresh_token?: string };
			const session = refreshTokens.get(body.refresh_token ?? "");
			const user = session && users.get(session.userId);
			if (settings.refuseRefresh || !session || !user) {
				return failure(400, "refresh_token_not_found");
			}
			refreshTokens.delete(body.refresh_token ?? "");
			return json(await newSession(user, session.sessionId));
		}

		if (target === "admin") {
			return admin(request, url, url.pathname.split("/admin/users/")[1]);
		}

		const caller = await tokenHolder(request);
		if (!caller) return failure(403, "bad_jwt");
		const live = sessions.has(caller.sessionId);
		if (target === "user" && request.method === "PUT") {
			if (!live) return failure(403, "session_not_found");
			return changePassword(request, caller.user, caller.sessionId);
		}
		if (!live) return failure(403, "bad_jwt");
		if (target === "user") return json(publicUser(caller.user));

		// Logout with scope "local" ends only the caller's session.
		sessions.delete(caller.sessionId);
		for (const [token, session] of refreshTokens) {
			if (session.sessionId === caller.sessionId) refreshTokens.delete(token);
		}
		return new Response(null, { status: 204 });
	}

	return { fetch: handle, addUser, users, faults, requests, settings, endSessions, ageSessions };
}

export type FakeAuth = ReturnType<typeof createFakeAuth>;

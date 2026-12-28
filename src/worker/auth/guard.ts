import { createMiddleware } from "hono/factory";
import { checkSession } from "./session.ts";
import type { Role, User } from "./user.ts";

export const ERROR_STATUS = {
	unauthenticated: 401,
	no_access: 403,
	auth_unavailable: 503,
} as const;

/**
 * Put in front of a route that needs a logged-in user. Handlers take the user's ID only from
 * `c.get("user")`, never from the request.
 */
export const requireUser = (role?: Role) =>
	createMiddleware<{ Bindings: Env; Variables: { user: User } }>(async (c, next) => {
		c.header("Cache-Control", "no-store");
		const session = await checkSession(c);
		if (typeof session === "string") {
			return c.json({ error: session }, ERROR_STATUS[session]);
		}
		if (role && session.role !== role) return c.json({ error: "no_access" }, 403);
		c.set("user", session);
		await next();
	});

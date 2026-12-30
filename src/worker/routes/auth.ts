import { Hono } from "hono";
import { ERROR_STATUS, requireUser } from "../auth/guard.ts";
import { changePassword, logIn, logOut } from "../auth/session.ts";

const LOGIN_STATUS = {
	...ERROR_STATUS,
	invalid_credentials: 401,
	too_many_attempts: 429,
} as const;

const PASSWORD_STATUS = {
	...ERROR_STATUS,
	invalid_input: 400,
	password_too_short: 422,
	password_too_long: 422,
	same_password: 422,
	wrong_password: 422,
	weak_password: 422,
	too_many_attempts: 429,
	unclear: 503,
} as const;

async function fields(request: Request): Promise<Record<string, unknown>> {
	const body: unknown = await request.json().catch(() => null);
	return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
}

async function credentials(request: Request) {
	const { email, password } = await fields(request);
	if (typeof email !== "string" || typeof password !== "string") return null;
	const address = email.trim().toLowerCase();
	return address && password ? { email: address, password } : null;
}

export const authRoutes = new Hono<{ Bindings: Env }>()
	.post("/login", async (c) => {
		const input = await credentials(c.req.raw);
		if (!input) return c.json({ error: "invalid_input" }, 400);

		const result = await logIn(c, input.email, input.password);
		c.header("Cache-Control", "no-store");
		if (typeof result === "string") return c.json({ error: result }, LOGIN_STATUS[result]);
		return c.json(result);
	})
	// Not behind `requireUser`: its own client would use up the refresh token.
	.post("/password", async (c) => {
		const { currentPassword, newPassword } = await fields(c.req.raw);

		const result = await changePassword(c, currentPassword, newPassword);
		c.header("Cache-Control", "no-store");
		if (result === "changed") return c.body(null, 204);
		return c.json({ error: result }, PASSWORD_STATUS[result]);
	})
	.post("/logout", async (c) => {
		await logOut(c);
		return c.body(null, 204);
	})
	.get("/me", requireUser(), (c) => c.json(c.get("user")));

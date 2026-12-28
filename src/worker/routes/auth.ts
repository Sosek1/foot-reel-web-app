import { Hono } from "hono";
import { ERROR_STATUS, requireUser } from "../auth/guard.ts";
import { logIn, logOut } from "../auth/session.ts";

const LOGIN_STATUS = {
	...ERROR_STATUS,
	invalid_credentials: 401,
	too_many_attempts: 429,
} as const;

async function credentials(request: Request) {
	const body: unknown = await request.json().catch(() => null);
	if (typeof body !== "object" || body === null) return null;
	const { email, password } = body as Record<string, unknown>;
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
	.post("/logout", async (c) => {
		await logOut(c);
		return c.body(null, 204);
	})
	.get("/me", requireUser(), (c) => c.json(c.get("user")));

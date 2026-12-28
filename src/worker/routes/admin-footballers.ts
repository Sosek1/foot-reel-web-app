import { Hono } from "hono";
import {
	createFootballer,
	listFootballers,
	setFootballerPassword,
	type AccountError,
} from "../accounts/footballers.ts";

const STATUS: Record<AccountError, 400 | 404 | 409 | 503> = {
	invalid_input: 400,
	not_found: 404,
	email_taken: 409,
	auth_unavailable: 503,
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+$/;

/** Anything else in the body, such as a role, is ignored. */
async function newFootballer(request: Request) {
	const body: unknown = await request.json().catch(() => null);
	if (typeof body !== "object" || body === null) return null;
	const { name, email } = body as Record<string, unknown>;
	if (typeof name !== "string" || typeof email !== "string") return null;
	const input = { name: name.trim(), email: email.trim().toLowerCase() };
	const valid =
		input.name.length >= 1 &&
		input.name.length <= 80 &&
		input.email.length <= 254 &&
		EMAIL.test(input.email);
	return valid ? input : null;
}

/** Mounted behind the administrator's guard in `index.ts`. */
export const adminFootballerRoutes = new Hono<{ Bindings: Env }>()
	.get("/", async (c) => {
		const result = await listFootballers(c.env);
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json({ footballers: result });
	})
	.post("/", async (c) => {
		const input = await newFootballer(c.req.raw);
		if (!input) return c.json({ error: "invalid_input" }, 400);
		const result = await createFootballer(c.env, input);
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json(result, 201);
	})
	.post("/:id/password", async (c) => {
		const id = c.req.param("id");
		if (!UUID.test(id)) return c.json({ error: "not_found" }, 404);
		const result = await setFootballerPassword(c.env, id);
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json(result);
	});

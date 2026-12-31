import { Hono } from "hono";
import { listCountedFootballers, type ListError } from "../accounts/footballer-list.ts";
import {
	createFootballer,
	setFootballerPassword,
	type AccountError,
} from "../accounts/footballers.ts";
import { UUID } from "../clips/clips.ts";
import { footballerOrders } from "../orders/admin-orders.ts";

const STATUS: Record<AccountError | ListError, 400 | 404 | 409 | 503> = {
	invalid_input: 400,
	not_found: 404,
	email_taken: 409,
	auth_unavailable: 503,
	storage_unavailable: 503,
};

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
		const result = await listCountedFootballers(c.env);
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json(result);
	})
	.get("/:id/orders", async (c) => {
		const id = c.req.param("id");
		if (!UUID.test(id)) return c.json({ error: "not_found" }, 404);
		// As for clips: the bucket's keys tell letter cases apart, the table does not.
		const result = await footballerOrders(c.env, id.toLowerCase());
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json({ orders: result });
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

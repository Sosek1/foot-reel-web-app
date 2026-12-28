import { Hono } from "hono";
import { bodyOf } from "./body.ts";
import { listOrders, placeOrder, type OrderError } from "../orders/orders.ts";
import type { User } from "../auth/user.ts";

const STATUS: Record<OrderError, 400 | 409 | 503> = {
	invalid_input: 400,
	clips_gone: 409,
	id_taken: 409,
	storage_unavailable: 503,
};

/**
 * Mounted behind the footballer's guard in `index.ts`. Whose orders these are comes only from the
 * session.
 */
export const orderRoutes = new Hono<{ Bindings: Env; Variables: { user: User } }>()
	.get("/", async (c) => {
		const result = await listOrders(c.env, c.var.user.id);
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json({ orders: result });
	})
	.put("/:id", async (c) => {
		const body = await bodyOf(c.req.raw);
		const result = await placeOrder(c.env, c.var.user.id, c.req.param("id"), body);
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json(result);
	});

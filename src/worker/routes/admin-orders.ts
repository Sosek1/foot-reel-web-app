import { Hono } from "hono";
import { adminOrder, listAdminOrders, type AdminOrderError } from "../orders/admin-orders.ts";

const STATUS: Record<AdminOrderError, 404 | 503> = {
	not_found: 404,
	auth_unavailable: 503,
	storage_unavailable: 503,
};

/** Mounted behind the administrator's guard in `index.ts`. */
export const adminOrderRoutes = new Hono<{ Bindings: Env }>()
	.get("/", async (c) => {
		const result = await listAdminOrders(c.env);
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json({ orders: result });
	})
	.get("/:id", async (c) => {
		const result = await adminOrder(c.env, c.req.param("id"));
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json({ order: result });
	});

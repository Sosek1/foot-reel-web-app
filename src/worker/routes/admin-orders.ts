import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { UUID } from "../clips/clips.ts";
import { adminOrder, listAdminOrders, type AdminOrderError } from "../orders/admin-orders.ts";
import {
	confirmReel,
	discardReel,
	prepareReel,
	reelLink,
	removeReel,
	type ReelError,
} from "../reels/reels.ts";
import { bodyOf } from "./body.ts";

const STATUS: Record<AdminOrderError, 404 | 503> = {
	not_found: 404,
	auth_unavailable: 503,
	storage_unavailable: 503,
};

const REEL_STATUS: Record<ReelError, 400 | 404 | 409 | 422 | 503> = {
	invalid_input: 400,
	not_found: 404,
	not_uploaded: 409,
	in_use: 409,
	file_rejected: 422,
	storage_unavailable: 503,
};

type Ids = { Bindings: Env; Variables: { orderId: string; reelId: string } };

/** As for clips: the bucket's keys tell letter cases apart, the table does not. */
const ids = createMiddleware<Ids>(async (c, next) => {
	const orderId = c.req.param("id") ?? "";
	const reelId = c.req.param("reelId");
	if (!UUID.test(orderId) || (reelId !== undefined && !UUID.test(reelId))) {
		return c.json({ error: "not_found" }, 404);
	}
	c.set("orderId", orderId.toLowerCase());
	c.set("reelId", reelId?.toLowerCase() ?? "");
	await next();
});

/** Mounted behind the administrator's guard in `index.ts`. */
export const adminOrderRoutes = new Hono<Ids>()
	.get("/", async (c) => {
		const result = await listAdminOrders(c.env);
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json({ orders: result });
	})
	.get("/:id", async (c) => {
		const result = await adminOrder(c.env, c.req.param("id"));
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json({ order: result });
	})
	.post("/:id/reel/uploads", ids, async (c) => {
		const result = await prepareReel(c.env, c.var.orderId, await bodyOf(c.req.raw));
		if (typeof result === "string") return c.json({ error: result }, REEL_STATUS[result]);
		return c.json(result, 201);
	})
	.delete("/:id/reel/uploads/:reelId", ids, async (c) => {
		const result = await discardReel(c.env, c.var.orderId, c.var.reelId);
		if (result !== "deleted") return c.json({ error: result }, REEL_STATUS[result]);
		return c.body(null, 204);
	})
	.put("/:id/reel/:reelId", ids, async (c) => {
		const { orderId, reelId } = c.var;
		const result = await confirmReel(c.env, orderId, reelId, await bodyOf(c.req.raw));
		if (typeof result === "string") return c.json({ error: result }, REEL_STATUS[result]);
		return c.json(result);
	})
	.get("/:id/reel/:reelId/link", ids, async (c) => {
		const result = await reelLink(c.env, c.var.orderId, c.var.reelId);
		if (typeof result === "string") return c.json({ error: result }, REEL_STATUS[result]);
		return c.json(result);
	})
	.delete("/:id/reel/:reelId", ids, async (c) => {
		const result = await removeReel(c.env, c.var.orderId, c.var.reelId);
		if (result !== "deleted") return c.json({ error: result }, REEL_STATUS[result]);
		return c.body(null, 204);
	});

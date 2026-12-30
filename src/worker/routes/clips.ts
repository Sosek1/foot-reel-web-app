import { Hono } from "hono";
import {
	noteClip,
	saveClip,
	setClipRemoved,
	unsaveClip,
	viewClip,
	watchableClips,
} from "../clips/clips.ts";
import { bodyOf } from "./body.ts";
import type { User } from "../auth/user.ts";

/**
 * Mounted behind the footballer's guard in `index.ts`. Whose clips these are comes only from the
 * session: a request names at most one of the footballer's own clips.
 */
export const clipRoutes = new Hono<{ Bindings: Env; Variables: { user: User } }>()
	.get("/", async (c) => {
		const result = await watchableClips(c.env, c.var.user.id);
		// Reading the lists and signing fail in one way only: something behind them is out.
		if (typeof result === "string") return c.json({ error: result }, 503);
		return c.json(result);
	})
	.put("/:id/mark", async (c) => {
		const result = await saveClip(c.env, c.var.user.id, c.req.param("id"));
		if (result === "saved") return c.body(null, 204);
		return c.json({ error: result }, result === "not_found" ? 404 : 503);
	})
	.put("/:id/view", async (c) => {
		const result = await viewClip(c.env, c.var.user.id, c.req.param("id"));
		if (result === "seen") return c.body(null, 204);
		return c.json({ error: result }, result === "not_found" ? 404 : 503);
	})
	.put("/:id/note", async (c) => {
		const body = await bodyOf(c.req.raw);
		const result = await noteClip(c.env, c.var.user.id, c.req.param("id"), body);
		if (result === "saved") return c.body(null, 204);
		const status = result === "invalid_input" ? 400 : result === "not_found" ? 404 : 503;
		return c.json({ error: result }, status);
	})
	.put("/:id/removed", async (c) => {
		const result = await setClipRemoved(c.env, c.var.user.id, c.req.param("id"), true);
		if (result === "done") return c.body(null, 204);
		return c.json({ error: result }, result === "not_found" ? 404 : 503);
	})
	.delete("/:id/removed", async (c) => {
		const result = await setClipRemoved(c.env, c.var.user.id, c.req.param("id"), false);
		if (result === "done") return c.body(null, 204);
		return c.json({ error: result }, result === "not_found" ? 404 : 503);
	})
	.delete("/:id/mark", async (c) => {
		const result = await unsaveClip(c.env, c.var.user.id, c.req.param("id"));
		if (result === "deleted") return c.body(null, 204);
		return c.json({ error: result }, result === "not_found" ? 404 : 503);
	});

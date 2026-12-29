import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import {
	confirmUpload,
	deleteClip,
	discardUpload,
	downloadLink,
	poolClips,
	prepareUpload,
	UUID,
	watchLink,
	type ClipError,
} from "../clips/clips.ts";
import { bodyOf } from "./body.ts";

const STATUS: Record<ClipError, 400 | 404 | 409 | 422 | 503> = {
	invalid_input: 400,
	not_found: 404,
	duplicate: 409,
	not_uploaded: 409,
	ordered: 409,
	in_pool: 409,
	file_rejected: 422,
	auth_unavailable: 503,
	storage_unavailable: 503,
};

type Ids = { Bindings: Env; Variables: { footballerId: string; clipId: string } };

/** IDs are lower-cased here: the bucket's keys tell letter cases apart, the table does not. */
const ids = createMiddleware<Ids>(async (c, next) => {
	const footballerId = c.req.param("id") ?? "";
	const clipId = c.req.param("clipId");
	if (!UUID.test(footballerId) || (clipId !== undefined && !UUID.test(clipId))) {
		return c.json({ error: "not_found" }, 404);
	}
	c.set("footballerId", footballerId.toLowerCase());
	c.set("clipId", clipId?.toLowerCase() ?? "");
	await next();
});

/** Mounted behind the administrator's guard in `index.ts`. */
export const adminClipRoutes = new Hono<Ids>()
	.get("/", ids, async (c) => {
		const result = await poolClips(c.env, c.var.footballerId);
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json({ clips: result });
	})
	.post("/uploads", ids, async (c) => {
		const result = await prepareUpload(c.env, c.var.footballerId, await bodyOf(c.req.raw));
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json(result, "duplicate" in result ? 200 : 201);
	})
	.delete("/uploads/:clipId", ids, async (c) => {
		const result = await discardUpload(c.env, c.var.footballerId, c.var.clipId);
		if (result !== "deleted") return c.json({ error: result }, STATUS[result]);
		return c.body(null, 204);
	})
	.put("/:clipId", ids, async (c) => {
		const { footballerId, clipId } = c.var;
		const result = await confirmUpload(c.env, footballerId, clipId, await bodyOf(c.req.raw));
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json(result);
	})
	.get("/:clipId/link", ids, async (c) => {
		const result = await watchLink(c.env, c.var.footballerId, c.var.clipId);
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json(result);
	})
	.get("/:clipId/download", ids, async (c) => {
		const result = await downloadLink(c.env, c.var.footballerId, c.var.clipId);
		if (typeof result === "string") return c.json({ error: result }, STATUS[result]);
		return c.json(result);
	})
	.delete("/:clipId", ids, async (c) => {
		const result = await deleteClip(c.env, c.var.footballerId, c.var.clipId);
		if (result !== "deleted") return c.json({ error: result }, STATUS[result]);
		return c.body(null, 204);
	});

import { Hono } from "hono";
import { watchableClips } from "../clips/clips.ts";
import type { User } from "../auth/user.ts";

/**
 * Mounted behind the footballer's guard in `index.ts`. Whose clips these are comes only from the
 * session: nothing in the request is read.
 */
export const clipRoutes = new Hono<{ Bindings: Env; Variables: { user: User } }>().get(
	"/",
	async (c) => {
		const result = await watchableClips(c.env, c.var.user.id);
		// Reading the list and signing fail in one way only: something behind it is out.
		if (typeof result === "string") return c.json({ error: result }, 503);
		return c.json({ clips: result });
	},
);

import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { authRoutes } from "./routes/auth.ts";

const app = new Hono<{ Bindings: Env }>();

app.use("/api/*", csrf());
app.get("/api/health", (c) => c.json({ status: "ok", commit: c.env.COMMIT_SHA }));
app.route("/api", authRoutes);

export default app;

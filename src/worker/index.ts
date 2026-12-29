import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { requireUser } from "./auth/guard.ts";
import { adminClipRoutes } from "./routes/admin-clips.ts";
import { adminFootballerRoutes } from "./routes/admin-footballers.ts";
import { adminOrderRoutes } from "./routes/admin-orders.ts";
import { authRoutes } from "./routes/auth.ts";
import { clipRoutes } from "./routes/clips.ts";
import { orderRoutes } from "./routes/orders.ts";
import { storageCheckRoutes } from "./routes/storage-check.ts";

const app = new Hono<{ Bindings: Env }>();

app.use("/api/*", csrf());
app.get("/api/health", (c) => c.json({ status: "ok", commit: c.env.COMMIT_SHA }));
app.route("/api", authRoutes);
app.route("/api/storage-check", storageCheckRoutes);
// Everything for administrators is behind the guard, including routes added later.
app.use("/api/admin/*", requireUser("admin"));
app.route("/api/admin/footballers", adminFootballerRoutes);
app.route("/api/admin/footballers/:id/clips", adminClipRoutes);
app.route("/api/admin/orders", adminOrderRoutes);
// The same for a footballer's own clips.
app.use("/api/clips/*", requireUser("footballer"));
app.route("/api/clips", clipRoutes);
app.use("/api/orders/*", requireUser("footballer"));
app.route("/api/orders", orderRoutes);

export default app;

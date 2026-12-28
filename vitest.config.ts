import { defineConfig } from "vitest/config";

// Separate from vite.config.ts, so tests do not load the Cloudflare plugin.
export default defineConfig({
	test: {
		environment: "node",
		include: ["src/worker/**/*.test.ts", "src/react-app/lib/**/*.test.ts"],
	},
});

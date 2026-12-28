import { afterEach, expect, it, vi } from "vitest";
import { api, isUnclear } from "./api.ts";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

it("gives up on a server that never answers, with an unclear result", async () => {
	const limit = new AbortController();
	const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(limit.signal);
	vi.stubGlobal(
		"fetch",
		(_: string, init?: RequestInit) =>
			new Promise((_resolve, reject) => {
				init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
			}),
	);

	const answer = api("/api/anything", {}, "PUT");
	limit.abort();
	const result = await answer;

	expect(timeout).toHaveBeenCalledWith(60_000);
	expect(result).toEqual({ ok: false, status: 0, error: "network" });
	expect(isUnclear(result)).toBe(true);
});

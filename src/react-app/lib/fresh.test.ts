import { describe, expect, it } from "vitest";
import type { ApiResult } from "./api.ts";
import { createFresh } from "./fresh.ts";

/** A source whose answers are given by hand, in any order. */
function setup(merge?: (old: string, next: string) => string) {
	const waiting: ((result: ApiResult<string>) => void)[] = [];
	const refused: number[] = [];
	const fresh = createFresh<string>(
		() => new Promise((resolve) => void waiting.push(resolve)),
		(result) => {
			if (result.ok || (result.status !== 401 && result.status !== 403)) return false;
			refused.push(result.status);
			return true;
		},
		merge,
	);
	async function answer(index: number, result: ApiResult<string>) {
		waiting[index]!(result);
		await Promise.resolve();
		await Promise.resolve();
	}
	return { fresh, answer, refused, asked: () => waiting.length };
}

const ok = (data: string): ApiResult<string> => ({ ok: true, data });
const fail = (status = 503): ApiResult<string> => ({ ok: false, status, error: "x" });
const loaded = (data: string, stale = false, retrying = false) => ({
	kind: "loaded",
	data,
	stale,
	retrying,
});

describe("createFresh", () => {
	it("starts as loading and takes the answer", async () => {
		const { fresh, answer } = setup();
		let told = 0;
		fresh.subscribe(() => told++);
		fresh.load(true);
		expect(fresh.snapshot()).toEqual({ kind: "loading" });

		await answer(0, ok("a"));

		expect(fresh.snapshot()).toEqual(loaded("a"));
		expect(told).toBe(1);
	});

	it("ignores an older answer that comes late", async () => {
		const { fresh, answer } = setup();
		fresh.load(true);
		fresh.load(false);

		await answer(1, ok("new"));
		await answer(0, ok("old"));

		expect(fresh.snapshot()).toEqual(loaded("new"));
	});

	it("keeps the data when a refresh fails, until one succeeds", async () => {
		const { fresh, answer } = setup();
		fresh.load(true);
		await answer(0, ok("a"));
		fresh.load(false);
		await answer(1, fail());

		expect(fresh.snapshot()).toEqual(loaded("a", true));

		fresh.load(false);
		await answer(2, ok("b"));
		expect(fresh.snapshot()).toEqual(loaded("b"));
	});

	it("says so when the first load fails, and loads anew on a retry", async () => {
		const { fresh, answer } = setup();
		fresh.load(true);
		await answer(0, fail());
		expect(fresh.snapshot()).toEqual({ kind: "failed" });

		fresh.retry();
		expect(fresh.snapshot()).toEqual({ kind: "loading" });
		await answer(1, ok("a"));
		expect(fresh.snapshot()).toEqual(loaded("a"));
	});

	it("shows a retry over stale data as under way", async () => {
		const { fresh, answer } = setup();
		fresh.load(true);
		await answer(0, ok("a"));
		fresh.load(false);
		await answer(1, fail());

		fresh.retry();
		expect(fresh.snapshot()).toEqual(loaded("a", true, true));
		await answer(2, fail());
		expect(fresh.snapshot()).toEqual(loaded("a", true));
	});

	it("never leaves the screen for a refused background refresh", async () => {
		const { fresh, answer, refused } = setup();
		fresh.load(true);
		await answer(0, ok("a"));
		fresh.load(false);
		await answer(1, fail(401));

		expect(refused).toEqual([]);
		expect(fresh.snapshot()).toEqual(loaded("a", true));
	});

	it.each([401, 403])("leaves on %i for the first load and for a retry", async (status) => {
		const first = setup();
		first.fresh.load(true);
		await first.answer(0, fail(status));
		expect(first.refused).toEqual([status]);

		const again = setup();
		again.fresh.load(true);
		await again.answer(0, ok("a"));
		again.fresh.load(false);
		await again.answer(1, fail(status));
		again.fresh.retry();
		await again.answer(2, fail(status));
		expect(again.refused).toEqual([status]);
	});

	it("still leaves when a background load overtakes an unanswered first one", async () => {
		const { fresh, answer, refused } = setup();
		fresh.load(true);
		fresh.load(false);
		await answer(1, fail(401));

		expect(refused).toEqual([401]);
	});

	it("makes one request of refreshes asked for in the same moment, and another later", async () => {
		const { fresh, answer, asked } = setup();
		fresh.load(true);
		await answer(0, ok("a"));

		fresh.refresh();
		fresh.refresh();
		await Promise.resolve();
		expect(asked()).toBe(2);
		await answer(1, ok("b"));
		expect(fresh.snapshot()).toEqual(loaded("b"));

		fresh.refresh();
		await Promise.resolve();
		expect(asked()).toBe(3);
	});

	it("merges a new answer only into data on the screen", async () => {
		const { fresh, answer } = setup((old, next) => `${old}+${next}`);
		fresh.load(true);
		await answer(0, ok("a"));
		expect(fresh.snapshot()).toEqual(loaded("a"));
		fresh.load(false);
		await answer(1, ok("b"));
		expect(fresh.snapshot()).toEqual(loaded("a+b"));
	});

	it("shows the data anew as loading when told to, without leaving on a refusal", async () => {
		const { fresh, answer, refused } = setup();
		fresh.load(true);
		await answer(0, ok("a"));

		fresh.anew();
		expect(fresh.snapshot()).toEqual({ kind: "loading" });
		await answer(1, fail(401));

		expect(fresh.snapshot()).toEqual({ kind: "failed" });
		expect(refused).toEqual([]);
	});
});

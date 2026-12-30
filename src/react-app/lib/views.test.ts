import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiResult } from "./api.ts";
import { createViews, type ViewStorage } from "./views.ts";

const ok: ApiResult<null> = { ok: true, data: null };
const fail = (status: number): ApiResult<null> => ({ ok: false, status, error: "no" });

function memoryStorage(): ViewStorage & { map: Map<string, string> } {
	const map = new Map<string, string>();
	return {
		map,
		get length() {
			return map.size;
		},
		key: (i) => [...map.keys()][i] ?? null,
		getItem: (key) => map.get(key) ?? null,
		setItem: (key, value) => void map.set(key, value),
		removeItem: (key) => void map.delete(key),
	};
}

function setup(storage: ViewStorage | null = memoryStorage(), account = "me") {
	const sent: string[] = [];
	const waiting: ((result: ApiResult<unknown>) => void)[] = [];
	const refused = vi.fn();
	const views = createViews({
		account,
		storage,
		send: (clipId) => {
			sent.push(clipId);
			return new Promise<ApiResult<unknown>>((resolve) => waiting.push(resolve));
		},
		onRefused: refused,
	});
	views.start();
	const answer = async (result: ApiResult<unknown> = ok) => {
		waiting.shift()!(result);
		await vi.advanceTimersByTimeAsync(0);
	};
	const watched = () => [...views.snapshot()].sort();
	return { views, sent, answer, refused, watched };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("watched clips", () => {
	it("counts at once, keeps the view on the phone and forgets it once the server has it", async () => {
		const storage = memoryStorage();
		const { views, sent, answer, watched } = setup(storage);
		views.see("a");

		expect(watched()).toEqual(["a"]);
		expect([...storage.map.keys()]).toEqual(["foot-reel-view:me:a"]);
		expect(sent).toEqual(["a"]);

		await answer();
		expect(storage.map.size).toBe(0);
		expect(watched()).toEqual(["a"]);
	});

	it("sends a clip seen again, or already known to the server, no second time", async () => {
		const { views, sent, answer } = setup();
		const listener = vi.fn();
		views.subscribe(listener);
		views.list(["known"]);
		views.see("a");
		views.see("a");
		views.see("known");
		const before = views.snapshot();
		views.see("a");
		await answer();
		views.see("a");

		expect(sent).toEqual(["a"]);
		expect(views.snapshot()).toBe(before);
		expect(listener).toHaveBeenCalledTimes(2);
	});

	it("sends one at a time, in the order seen", async () => {
		const { views, sent, answer } = setup();
		views.see("a");
		views.see("b");
		expect(sent).toEqual(["a"]);
		await answer();
		expect(sent).toEqual(["a", "b"]);
	});

	it("never makes a clip new again with a late list", async () => {
		const { views, answer, watched } = setup();
		views.see("a");
		await answer();
		views.list(["b"]);
		views.list([]);
		expect(watched()).toEqual(["a", "b"]);
	});

	it.each([0, 500, 503, 418])("waits after %i until there is a reason to try", async (status) => {
		const storage = memoryStorage();
		const { views, sent, answer } = setup(storage);
		views.see("a");
		await answer(fail(status));
		expect(sent).toEqual(["a"]);
		expect(storage.map.size).toBe(1);

		views.resume();
		expect(sent).toEqual(["a", "a"]);
		await answer(fail(status));
		views.see("b");
		expect(sent).toEqual(["a", "a", "a"]);
	});

	it("forgets a view of a clip that is gone and goes on", async () => {
		const storage = memoryStorage();
		const { views, sent, answer } = setup(storage);
		views.see("a");
		views.see("b");
		await answer(fail(404));
		expect(sent).toEqual(["a", "b"]);
		expect([...storage.map.keys()]).toEqual(["foot-reel-view:me:b"]);
	});

	it.each([401, 403])("stops at %i and says so", async (status) => {
		const storage = memoryStorage();
		const { views, sent, answer, refused } = setup(storage);
		views.see("a");
		views.see("b");
		await answer(fail(status));
		expect(refused).toHaveBeenCalledWith(status);
		expect(sent).toEqual(["a"]);
		expect(storage.map.size).toBe(2);
	});

	it("sends what an earlier page left, for its own account only", async () => {
		const storage = memoryStorage();
		storage.map.set("foot-reel-view:me:a", "1");
		storage.map.set("foot-reel-view:other:b", "1");
		const { sent, watched } = setup(storage);
		expect(watched()).toEqual(["a"]);
		expect(sent).toEqual(["a"]);
	});

	it.each([
		["no storage", null],
		[
			"blocked storage",
			new Proxy(memoryStorage(), {
				get() {
					throw new Error("blocked");
				},
			}),
		],
	] as const)("works with %s", async (_, storage) => {
		const { views, sent, answer, watched } = setup(storage);
		views.see("a");
		await answer();
		expect(sent).toEqual(["a"]);
		expect(watched()).toEqual(["a"]);
	});

	it("sends nothing by itself once stopped", async () => {
		const { views, sent, answer } = setup();
		views.see("a");
		views.see("b");
		views.stop();
		await answer();
		expect(sent).toEqual(["a"]);
	});
});

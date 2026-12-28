import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiResult } from "./api.ts";
import { createMarks, type MarkStorage } from "./marks.ts";

const ok: ApiResult<null> = { ok: true, data: null };
const fail = (status: number): ApiResult<null> => ({ ok: false, status, error: "no" });

function memoryStorage(): MarkStorage & { map: Map<string, string> } {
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

/** A server whose answers the test gives one by one. */
function fakeServer() {
	const sent: [string, boolean][] = [];
	const waiting: ((result: ApiResult<unknown>) => void)[] = [];
	let open = 0;
	let most = 0;
	const send = (clipId: string, saved: boolean) => {
		sent.push([clipId, saved]);
		most = Math.max(most, ++open);
		return new Promise<ApiResult<unknown>>((resolve) =>
			waiting.push((result) => {
				open--;
				resolve(result);
			}),
		);
	};
	const answer = async (result: ApiResult<unknown> = ok) => {
		waiting.shift()!(result);
		await vi.advanceTimersByTimeAsync(0);
	};
	return { send, answer, sent, most: () => most };
}

function setup(storage: MarkStorage | null = memoryStorage(), account = "me") {
	const server = fakeServer();
	const refused = vi.fn();
	const marks = createMarks({ account, storage, send: server.send, onRefused: refused });
	marks.start();
	const saved = () => [...marks.snapshot().saved].sort();
	const trouble = () => marks.snapshot().trouble;
	return { marks, server, refused, saved, trouble };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("saving clips", () => {
	it("shows a tap at once, keeps it on the phone and drops it once the server has it", async () => {
		const storage = memoryStorage();
		const { marks, server, saved } = setup(storage);
		marks.tap("a", true);

		expect(saved()).toEqual(["a"]);
		expect(storage.map.size).toBe(1);
		expect(server.sent).toEqual([["a", true]]);

		await server.answer();
		expect(storage.map.size).toBe(0);
		expect(saved()).toEqual(["a"]);
	});

	it("tells its listeners about each change", async () => {
		const { marks, server } = setup();
		const listener = vi.fn();
		marks.subscribe(listener);
		const before = marks.snapshot();

		marks.tap("a", true);

		expect(listener).toHaveBeenCalled();
		expect(marks.snapshot()).not.toBe(before);
		await server.answer();
		expect(marks.snapshot()).toBe(marks.snapshot());
	});

	it("sends one request at a time and ends in the last wanted state", async () => {
		const { marks, server, saved } = setup();
		marks.tap("a", true);
		marks.tap("a", false);
		marks.tap("a", true);
		marks.tap("a", false);
		marks.tap("b", true);

		await server.answer();
		await server.answer();
		await server.answer();

		expect(server.sent).toEqual([["a", true], ["a", false], ["b", true]]);
		expect(server.most()).toBe(1);
		expect(saved()).toEqual(["b"]);
	});

	it("keeps a tap made during a request for the same clip", async () => {
		const storage = memoryStorage();
		const { marks, server, saved } = setup(storage);
		marks.tap("a", true);
		marks.tap("a", false);
		await server.answer();

		expect(storage.map.size).toBe(1);
		expect(saved()).toEqual([]);
		await server.answer();
		expect(storage.map.size).toBe(0);
	});

	it("lays waiting taps over the server's list", () => {
		const { marks, saved } = setup();
		marks.list(["a", "b"], marks.ticket());

		marks.tap("a", false);
		marks.tap("c", true);

		expect(saved()).toEqual(["b", "c"]);
	});

	it("does not let a list asked for before a confirmation undo the tap", async () => {
		const { marks, server, saved } = setup();
		const early = marks.ticket();
		marks.tap("a", true);
		await server.answer();

		marks.list([], early);
		expect(saved()).toEqual(["a"]);

		// Asked for afterwards: now the server's word counts, e.g. un-saved on another phone.
		marks.list([], marks.ticket());
		expect(saved()).toEqual([]);
	});

	it("ignores a list that arrives after a newer one", async () => {
		const { marks, server, saved } = setup();
		const early = marks.ticket();
		marks.tap("a", true);
		await server.answer();
		marks.list(["a"], marks.ticket());

		marks.list([], early);

		expect(saved()).toEqual(["a"]);
	});

	it.each([
		["a lost connection", 0, "offline"],
		["a server error", 503, "server"],
	] as const)("keeps the tap after %s, stops and says so", async (_, status, trouble) => {
		const storage = memoryStorage();
		const { marks, server, saved, trouble: shown } = setup(storage);
		marks.tap("a", true);
		marks.tap("b", true);
		await server.answer(fail(status));

		expect(shown()).toBe(trouble);
		expect(saved()).toEqual(["a", "b"]);
		expect(storage.map.size).toBe(2);
		expect(server.sent).toHaveLength(1);

		marks.resume();
		await server.answer();
		await server.answer();
		expect(shown()).toBe(null);
		expect(storage.map.size).toBe(0);
	});

	it("starts again on the next tap", async () => {
		const { marks, server } = setup();
		marks.tap("a", true);
		await server.answer(fail(0));

		marks.tap("b", true);

		expect(server.sent).toEqual([["a", true], ["a", true]]);
	});

	it("drops a tap for a clip that is gone and goes on", async () => {
		const storage = memoryStorage();
		const { marks, server, saved, trouble } = setup(storage);
		marks.tap("a", true);
		marks.tap("b", true);

		await server.answer(fail(404));
		await server.answer();

		expect(saved()).toEqual(["b"]);
		expect(trouble()).toBe(null);
		expect(storage.map.size).toBe(0);
	});

	it.each([401, 403])("keeps the taps for the next login after %i", async (status) => {
		const storage = memoryStorage();
		const first = setup(storage);
		first.marks.tap("a", true);
		await first.server.answer(fail(status));

		expect(first.refused).toHaveBeenCalledWith(status);
		expect(storage.map.size).toBe(1);

		const second = setup(storage);
		expect(second.saved()).toEqual(["a"]);
		expect(second.server.sent).toEqual([["a", true]]);
	});

	it("says not saved yet when a request takes over 3 seconds", async () => {
		const { marks, server, trouble } = setup();
		marks.tap("a", true);
		await vi.advanceTimersByTimeAsync(3000);
		expect(trouble()).toBe(null);
		await vi.advanceTimersByTimeAsync(1);
		expect(trouble()).toBe("offline");

		await server.answer();
		expect(trouble()).toBe(null);
	});

	it("keeps the taps of each account apart", () => {
		const storage = memoryStorage();
		setup(storage, "me").marks.tap("a", true);

		expect(setup(storage, "you").saved()).toEqual([]);
	});

	it("does not let two open tabs overwrite or remove each other's taps", async () => {
		const storage = memoryStorage();
		const one = setup(storage);
		const two = setup(storage);
		one.marks.tap("a", true);
		two.marks.tap("b", true);
		expect(storage.map.size).toBe(2);

		two.marks.tap("a", false);
		await one.server.answer();

		// The other tab's newer tap on the same clip is still waiting.
		expect(storage.map.size).toBe(2);
		expect(setup(storage).saved()).toEqual(["b"]);
	});

	it.each([
		["is missing", null],
		[
			"throws",
			{
				get length(): number {
					throw new Error("blocked");
				},
				key: () => null,
				getItem: () => {
					throw new Error("blocked");
				},
				setItem: () => {
					throw new Error("full");
				},
				removeItem: () => {
					throw new Error("blocked");
				},
			},
		],
	])("works while the page is open when storage %s", async (_, storage) => {
		const { marks, server, saved } = setup(storage);
		marks.tap("a", true);
		await server.answer();
		expect(saved()).toEqual(["a"]);
	});

	it("sends nothing by itself while stopped, and takes up again when started", async () => {
		const { marks, server } = setup();
		marks.tap("a", true);
		marks.stop();
		marks.tap("b", true);
		await server.answer();
		expect(server.sent).toHaveLength(1);

		marks.start();
		expect(server.sent).toEqual([["a", true], ["b", true]]);
	});
});

describe("a job in the same queue", () => {
	it("goes right after the request in progress, ahead of waiting taps", async () => {
		const { marks, server } = setup();
		const order: string[] = [];
		marks.tap("a", true);
		marks.tap("b", true);

		const done = marks.run(async () => (order.push(`job after ${server.sent.length}`), 7));
		expect(order).toEqual([]);
		await server.answer();

		await expect(done).resolves.toBe(7);
		expect(order).toEqual(["job after 1"]);
		expect(server.sent).toEqual([["a", true], ["b", true]]);
	});

	it("runs also when the queue is stopped, once", async () => {
		const { marks, server } = setup();
		marks.tap("a", true);
		await server.answer(fail(0));
		const job = vi.fn(async () => "done");

		await expect(marks.run(job)).resolves.toBe("done");

		expect(job).toHaveBeenCalledTimes(1);
		expect(server.sent).toHaveLength(1);
	});
});

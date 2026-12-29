import { describe, expect, it, vi } from "vitest";
import type { ApiResult } from "./api.ts";
import { createDraft, type Order } from "./draft.ts";
import { createMarks } from "./marks.ts";

const order = (id: string, clipIds: string[], notes = ""): Order => ({
	id,
	clipIds,
	notes,
	createdAt: "2026-01-01T10:00:00Z",
	reel: null,
});

function memoryStorage() {
	const map = new Map<string, string>();
	return {
		map,
		get length() {
			return map.size;
		},
		key: (i: number) => [...map.keys()][i] ?? null,
		getItem: (key: string) => map.get(key) ?? null,
		setItem: (key: string, value: string) => void map.set(key, value),
		removeItem: (key: string) => void map.delete(key),
	};
}

type Sent = ApiResult<{ order: Order }>;
const fail = (status: number, error = "no"): Sent => ({ ok: false, status, error });

/** A draft over a server that stores the first content under an ID, as the real one does. */
function setup(storage = memoryStorage()) {
	const stored = new Map<string, Order>();
	const state = { answer: null as Sent | null, loseAnswer: false, sends: 0 };
	const send = vi.fn(async (id: string, clipIds: string[], notes: string): Promise<Sent> => {
		state.sends++;
		if (state.answer) return state.answer;
		if (!stored.has(id)) stored.set(id, order(id, clipIds, notes.trim()));
		return state.loseAnswer ? fail(0) : { ok: true, data: { order: stored.get(id)! } };
	});
	const fetchOrders = vi.fn(async (): Promise<ApiResult<{ orders: Order[] }>> => ({
		ok: true,
		data: { orders: [...stored.values()] },
	}));
	let ids = 0;
	const onSent = vi.fn();
	const onRefused = vi.fn();
	const draft = createDraft({
		account: "me",
		storage,
		newId: () => `order-${++ids}-${storage.map.size}-${Math.random()}`,
		send,
		fetchOrders,
		run: (job) => job(),
		onSent,
		onRefused,
	});
	const now = () => draft.snapshot();
	return { draft, now, send, fetchOrders, stored, state, onSent, onRefused, storage };
}

describe("the unsent order", () => {
	it("starts with nothing picked and keeps picks and notes on the phone", () => {
		const first = setup();
		expect(first.now().clipIds).toEqual([]);

		first.draft.toggle("a");
		first.draft.toggle("b");
		first.draft.toggle("a");
		first.draft.setNotes("tempo");

		const again = setup(first.storage);
		expect(again.now()).toMatchObject({ clipIds: ["b"], notes: "tempo", attempted: false });
		expect(again.now().id).toBe(first.now().id);
	});

	it("keeps the order of the pool and drops clips that are no longer saved or there", () => {
		const { draft, now } = setup();
		draft.pick(["c", "a", "b", "gone"]);

		draft.keep(["a", "b", "c"], new Set(["a", "c", "gone"]));

		expect(now().clipIds).toEqual(["a", "c"]);
	});

	it("stores the attempt before sending, and drops the draft on success", async () => {
		const { draft, now, send, storage, onSent } = setup();
		draft.pick(["a"]);
		const id = now().id;
		send.mockImplementationOnce(async () => {
			expect(JSON.parse(storage.map.values().next().value!)).toMatchObject({ attempted: true });
			return { ok: true, data: { order: order(id, ["a"]) } };
		});

		await expect(draft.send()).resolves.toEqual({ kind: "sent", order: order(id, ["a"]) });

		expect(onSent).toHaveBeenCalledWith(order(id, ["a"]));
		expect(now()).toMatchObject({ clipIds: [], notes: "", attempted: false, status: "idle" });
		expect(now().id).not.toBe(id);
		expect(storage.map.size).toBe(0);
	});

	it.each([
		["a lost connection", 0, "offline"],
		["a server error", 503, "failed"],
		["a refused content", 400, "failed"],
	])("keeps the draft after %s and sends nothing by itself", async (_, status, shown) => {
		const { draft, now, state } = setup();
		draft.pick(["a"]);
		draft.setNotes("uwaga");
		const id = now().id;
		state.answer = fail(status);

		await expect(draft.send()).resolves.toEqual({ kind: "kept" });

		expect(now()).toMatchObject({ id, clipIds: ["a"], notes: "uwaga", attempted: true, status: shown });
		expect(state.sends).toBe(1);
	});

	it("sends once on a double tap", async () => {
		const { draft, state } = setup();
		draft.pick(["a"]);

		await Promise.all([draft.send(), draft.send()]);

		expect(state.sends).toBe(1);
	});

	it("sends nothing when nothing is picked", async () => {
		const { draft, state } = setup();
		await draft.send();
		expect(state.sends).toBe(0);
	});

	it("shows the stored order when the draft was changed after an attempt that had arrived", async () => {
		const { draft, now, state } = setup();
		draft.pick(["a", "b"]);
		draft.setNotes("pierwsze");
		const id = now().id;
		state.loseAnswer = true;
		await draft.send();
		state.loseAnswer = false;
		draft.pick(["a", "c"]);
		draft.setNotes("drugie");

		const result = await draft.send();

		expect(result).toEqual({ kind: "sent", order: order(id, ["a", "b"], "pierwsze") });
		expect(now()).toMatchObject({ clipIds: ["c"], notes: "drugie", attempted: false });
		expect(now().id).not.toBe(id);
	});

	it("counts an attempted draft that is among the orders as sent, also after a reload", async () => {
		const first = setup();
		first.draft.pick(["a"]);
		first.state.loseAnswer = true;
		await first.draft.send();

		const again = setup(first.storage);
		again.stored.set(first.now().id, order(first.now().id, ["a"]));
		await again.draft.check();

		expect(again.onSent).toHaveBeenCalledWith(order(first.now().id, ["a"]));
		expect(again.now()).toMatchObject({ clipIds: [], attempted: false });
		expect(again.state.sends).toBe(0);
	});

	it("leaves an attempted draft that did not arrive, and asks nothing for a new one", async () => {
		const fresh = setup();
		fresh.draft.pick(["a"]);
		await fresh.draft.check();
		expect(fresh.fetchOrders).not.toHaveBeenCalled();

		fresh.state.answer = fail(0);
		await fresh.draft.send();
		await fresh.draft.check();

		expect(fresh.now()).toMatchObject({ clipIds: ["a"], attempted: true });
		expect(fresh.onSent).not.toHaveBeenCalled();
	});

	it("says when clips are gone, so the screen can fetch the list and drop them", async () => {
		const { draft, now, state } = setup();
		draft.pick(["a", "b"]);
		draft.setNotes("uwaga");
		state.answer = fail(409, "clips_gone");

		await expect(draft.send()).resolves.toEqual({ kind: "clips_gone" });
		draft.keep(["a"], new Set(["a", "b"]));

		expect(now()).toMatchObject({ clipIds: ["a"], notes: "uwaga", status: "idle" });
	});

	it("takes a new ID when the old one is taken", async () => {
		const { draft, now, state } = setup();
		draft.pick(["a"]);
		const id = now().id;
		state.answer = fail(409, "id_taken");

		await draft.send();

		expect(now().id).not.toBe(id);
		expect(now()).toMatchObject({ clipIds: ["a"], status: "failed" });
	});

	it.each([401, 403])("keeps the draft and leaves after %i", async (status) => {
		const { draft, state, onRefused, storage } = setup();
		draft.pick(["a"]);
		state.answer = fail(status);

		await draft.send();

		expect(onRefused).toHaveBeenCalledWith(status);
		expect(setup(storage).now()).toMatchObject({ clipIds: ["a"], attempted: true });
	});

	it("goes through the saving queue, also when it is stopped", async () => {
		const taps: string[] = [];
		const marks = createMarks({
			account: "me",
			storage: null,
			send: async (clipId) => (taps.push(clipId), { ok: false, status: 0, error: "network" }),
			onRefused: () => {},
		});
		marks.start();
		marks.tap("a", true);
		await new Promise((resolve) => setTimeout(resolve));
		const send = vi.fn(async (id: string): Promise<Sent> => ({ ok: true, data: { order: order(id, ["a"]) } }));
		const draft = createDraft({
			account: "me",
			storage: null,
			newId: () => "order",
			send,
			fetchOrders: async () => ({ ok: true, data: { orders: [] } }),
			run: marks.run,
			onSent: () => {},
			onRefused: () => {},
		});
		draft.pick(["a"]);

		await expect(draft.send()).resolves.toMatchObject({ kind: "sent" });
		expect(taps).toEqual(["a"]);
	});

	it("makes one order when a check answers while a send waits in the queue", async () => {
		const { draft, now, state, stored, storage } = setup();
		draft.pick(["a", "b"]);
		state.loseAnswer = true;
		await draft.send();
		state.loseAnswer = false;

		let free = () => {};
		const queue = new Promise<void>((resolve) => (free = resolve));
		let answer = () => {};
		const asked = new Promise<void>((resolve) => (answer = resolve));
		const sent: string[][] = [];
		const again = createDraft({
			account: "me",
			storage,
			newId: () => "new",
			send: async (id, clipIds) => {
				sent.push(clipIds);
				return { ok: true, data: { order: stored.get(id) ?? order(id, clipIds) } };
			},
			fetchOrders: async () => {
				await asked;
				return { ok: true, data: { orders: [...stored.values()] } };
			},
			run: async (job) => {
				await queue;
				return job();
			},
			onSent: () => {},
			onRefused: () => {},
		});
		const check = again.check();
		again.toggle("c");
		const sending = again.send();
		answer();
		await expect(check).resolves.toBeNull();
		expect(again.snapshot().status).toBe("sending");
		free();

		await expect(sending).resolves.toMatchObject({ kind: "sent", order: { id: now().id } });
		expect(sent).toEqual([["a", "b", "c"]]);
		expect(again.snapshot()).toMatchObject({ clipIds: ["c"], attempted: false });
	});

	it("ends an attempt without clips once the orders do not have it, and keeps its ID", async () => {
		const { draft, now, state } = setup();
		draft.pick(["a"]);
		const { id } = now();
		state.answer = fail(0);
		await draft.send();
		draft.toggle("a");
		expect(now().attempted).toBe(true);

		await expect(draft.check()).resolves.toBeNull();

		expect(now()).toMatchObject({ id, attempted: false });
	});

	it.each([
		["is missing", null],
		["holds nonsense", { ...memoryStorage(), getItem: () => "{" }],
	])("works when storage %s", (_, storage) => {
		const draft = createDraft({
			account: "me",
			storage,
			newId: () => "order",
			send: async () => fail(0),
			fetchOrders: async () => ({ ok: true, data: { orders: [] } }),
			run: (job) => job(),
			onSent: () => {},
			onRefused: () => {},
		});
		draft.toggle("a");
		expect(draft.snapshot().clipIds).toEqual(["a"]);
	});
});

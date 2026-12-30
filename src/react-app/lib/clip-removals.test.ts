import { describe, expect, it } from "vitest";
import type { ApiResult } from "./api.ts";
import { createClipRemovals } from "./clip-removals.ts";

const ok: ApiResult<null> = { ok: true, data: null };
const fail = (status: number): ApiResult<null> => ({ ok: false, status, error: "no" });

function setup() {
	const sent: [string, boolean][] = [];
	const refused: number[] = [];
	let answer: ApiResult<unknown> | Promise<ApiResult<unknown>> = ok;
	let time = 0;
	const ticket = () => ++time;
	const removals = createClipRemovals({
		ticket,
		send: async (clipId, removed) => {
			sent.push([clipId, removed]);
			return answer;
		},
		onRefused: (status) => refused.push(status),
	});
	const shown = () => [...removals.snapshot()].sort();
	const answers = (next: typeof answer) => (answer = next);
	return { removals, ticket, sent, refused, shown, answers };
}

describe("the removals of one account", () => {
	it("takes the server's removed clips, as one object until they change", () => {
		const { removals, ticket, shown } = setup();
		let heard = 0;
		removals.subscribe(() => heard++);

		removals.list(["a"], ticket());
		const first = removals.snapshot();
		removals.list(["a"], ticket());

		expect(shown()).toEqual(["a"]);
		expect(removals.snapshot()).toBe(first);
		expect(heard).toBe(1);
	});

	it("shows a removal and an undo only once the server confirms", async () => {
		const { removals, sent, shown } = setup();

		const removal = removals.set("a", true);
		expect(shown()).toEqual([]);
		expect(await removal).toBe("done");
		expect(shown()).toEqual(["a"]);

		expect(await removals.set("a", false)).toBe("done");
		expect(shown()).toEqual([]);
		expect(sent).toEqual([
			["a", true],
			["a", false],
		]);
	});

	it("is not changed by a list asked for before the change, and takes one asked for after", async () => {
		const { removals, ticket, shown } = setup();
		removals.list(["b"], ticket());
		const early = ticket();
		await removals.set("a", true);
		await removals.set("b", false);

		removals.list(["b"], early);
		expect(shown()).toEqual(["a"]);

		removals.list(["b"], ticket());
		expect(shown()).toEqual(["b"]);
	});

	it("ignores a list older than the newest one taken", () => {
		const { removals, ticket, shown } = setup();
		const early = ticket();
		removals.list(["a"], ticket());

		removals.list([], early);

		expect(shown()).toEqual(["a"]);
	});

	it.each([
		[0, "offline"],
		[500, "failed"],
		[503, "failed"],
		[404, "gone"],
	] as const)("answers to status %i with %s and changes nothing", async (status, outcome) => {
		const { removals, answers, shown, refused } = setup();
		answers(fail(status));

		expect(await removals.set("a", true)).toBe(outcome);

		expect(shown()).toEqual([]);
		expect(refused).toEqual([]);
	});

	it.each([401, 403] as const)("leaves the account on %i", async (status) => {
		const { removals, answers, refused } = setup();
		answers(fail(status));

		expect(await removals.set("a", true)).toBe("failed");
		expect(refused).toEqual([status]);
	});

	it("sends nothing for a second call while the answer is on the way", async () => {
		const { removals, answers, sent } = setup();
		let answer!: (result: ApiResult<unknown>) => void;
		answers(new Promise((resolve) => (answer = resolve)));

		const calls = [removals.set("a", true), removals.set("a", true)];
		answer(ok);

		expect(await Promise.all(calls)).toEqual(["done", "done"]);
		expect(sent).toHaveLength(1);
		answers(ok);
		await removals.set("a", false);
		expect(sent).toHaveLength(2);
	});
});

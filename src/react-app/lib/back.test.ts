import { describe, expect, it } from "vitest";
import { createBack } from "./back.ts";

/** A history whose moves arrive later, as the browser's do. */
function fakeHistory() {
	let depth = 0;
	const moves: (() => void)[] = [];
	let popped = () => {};
	const history = {
		pushState: () => void depth++,
		back: () => history.go(-1),
		go: (by: number) =>
			void moves.push(() => {
				depth += by;
				popped();
			}),
	};
	const arrive = () => {
		while (moves.length) moves.shift()!();
	};
	return { history, arrive, depth: () => depth, listen: (listener: () => void) => (popped = listener) };
}

function setup() {
	const fake = fakeHistory();
	const back = createBack<string>(fake.history);
	fake.listen(back.popped);
	return { ...fake, back, open: () => back.snapshot() };
}

describe("the phone's Back", () => {
	it("closes the top screen, one for each entry", () => {
		const { back, arrive, open, depth } = setup();
		back.open("pick");
		back.open("notes");
		expect(depth()).toBe(2);

		back.close();
		arrive();

		expect(open()).toEqual(["pick"]);
		expect(depth()).toBe(1);
	});

	it("changes nothing while blocked", () => {
		const { back, history, arrive, open, depth } = setup();
		back.open("pick");
		back.block(true);

		back.close();
		history.back();
		arrive();

		expect(open()).toEqual(["pick"]);
		expect(depth()).toBe(1);
	});

	it("puts one screen in the place of all, so Back from it leads out", () => {
		const { back, arrive, open, depth } = setup();
		back.open("pick");
		back.open("notes");

		back.replace("sent");
		arrive();
		expect(open()).toEqual(["sent"]);
		expect(depth()).toBe(1);

		back.close();
		arrive();
		expect(open()).toEqual([]);
		expect(depth()).toBe(0);
	});

	it("closes everything at once", () => {
		const { back, arrive, open, depth } = setup();
		back.open("pick");
		back.open("preview");

		back.clear();
		arrive();

		expect(open()).toEqual([]);
		expect(depth()).toBe(0);
	});

	it("opens nothing for an entry left from before a reload", () => {
		const { history, arrive, open } = setup();
		history.back();
		arrive();
		expect(open()).toEqual([]);
	});
});

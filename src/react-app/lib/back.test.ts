import { describe, expect, it } from "vitest";
import { createBack } from "./back.ts";

/** A history whose moves arrive later, as the browser's do. */
function fakeHistory() {
	let depth = 0;
	const states: unknown[] = [null];
	const moves: (() => void)[] = [];
	let popped: (state: unknown) => void = () => {};
	const history = {
		get state(): unknown {
			return states[depth];
		},
		pushState: (state: unknown) => {
			states.splice(++depth, Infinity, state);
		},
		back: () => history.go(-1),
		go: (by: number) =>
			void moves.push(() => {
				depth += by;
				popped(states[depth]);
			}),
	};
	const arrive = () => {
		while (moves.length) moves.shift()!();
	};
	return { history, arrive, depth: () => depth, listen: (listener: (state: unknown) => void) => (popped = listener) };
}

function setup(fake = fakeHistory()) {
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

	it("closes one screen when asked twice before the first close arrives", () => {
		const { back, arrive, open, depth } = setup();
		back.open("preview");
		back.open("note");

		back.close();
		back.close();
		arrive();
		expect(open()).toEqual(["preview"]);
		expect(depth()).toBe(1);

		back.close();
		arrive();
		expect(open()).toEqual([]);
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

	it.each([
		["one screen", ["password"], false],
		["two screens", ["page", "order"], false],
		["one screen and the guard", ["password"], true],
		["two screens and the guard", ["page", "order"], true],
	])("replaces during a close that is on its way, with %s", (_, stack, guard) => {
		const { back, arrive, open, depth } = setup();
		if (guard) back.guard(() => {});
		const beneath = guard ? 1 : 0;
		for (const screen of stack) back.open(screen);

		back.close();
		back.replace("next");
		arrive();

		expect(open()).toEqual(["next"]);
		expect(depth()).toBe(beneath + 1);

		back.close();
		arrive();
		expect(open()).toEqual([]);
		expect(depth()).toBe(beneath);
	});

	it("leaves nothing when everything is cleared right after such a replace", () => {
		const { back, arrive, open, depth } = setup();
		back.open("password");

		back.close();
		back.replace("next");
		back.clear();
		arrive();

		expect(open()).toEqual([]);
		expect(depth()).toBe(0);
	});

	it("replaces during a close with three screens open", () => {
		const { back, arrive, open, depth } = setup();
		for (const screen of ["page", "order", "preview"]) back.open(screen);

		back.close();
		back.replace("next");
		arrive();
		expect(open()).toEqual(["next"]);
		expect(depth()).toBe(1);
	});

	it("keeps an entry for each screen opened or replaced before the close arrives", () => {
		const { back, arrive, open, depth } = setup();
		back.open("password");

		back.close();
		back.replace("page");
		back.replace("other");
		back.open("order");
		// Nothing to go back over yet: this one is not heard.
		back.close();
		arrive();
		expect(open()).toEqual(["other", "order"]);
		expect(depth()).toBe(2);

		back.close();
		arrive();
		expect(open()).toEqual(["other"]);
		expect(depth()).toBe(1);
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

	it.each([
		["one screen", ["password"]],
		["two screens", ["reel", "preview"]],
	])("ends at the base when everything is closed during a close, with %s", (_, stack) => {
		const { back, arrive, open, depth } = setup();
		for (const screen of stack) back.open(screen);

		back.close();
		back.clear();
		arrive();

		expect(open()).toEqual([]);
		expect(depth()).toBe(0);

		back.open("pick");
		back.close();
		arrive();
		expect(open()).toEqual([]);
		expect(depth()).toBe(0);
	});

	it("closes as many screens as entries were left at once", () => {
		const { back, history, arrive, open } = setup();
		back.open("pick");
		back.open("notes");
		back.open("preview");

		history.go(-2);
		arrive();

		expect(open()).toEqual(["pick"]);
	});

	it("neither opens nor closes anything on Forward", () => {
		const { back, history, arrive, open, depth } = setup();
		back.open("pick");
		back.open("notes");
		back.close();
		arrive();

		history.go(1);
		arrive();
		expect(open()).toEqual(["pick"]);
		expect(depth()).toBe(1);

		back.close();
		arrive();
		expect(open()).toEqual([]);
		expect(depth()).toBe(0);
	});

	it("opens nothing for entries left from before a reload, and closes its own above them", () => {
		const before = setup();
		before.back.open("pick");
		before.back.open("notes");

		const { back, history, arrive, open, depth } = setup(before);
		back.open("pick");
		history.back();
		arrive();
		expect(open()).toEqual([]);
		expect(depth()).toBe(2);

		history.back();
		arrive();
		expect(open()).toEqual([]);

		back.open("pick");
		history.back();
		arrive();
		expect(open()).toEqual([]);
		expect(depth()).toBe(1);
	});
});

describe("the guard beneath the screens", () => {
	function guarded() {
		const fake = setup();
		let asked = 0;
		fake.back.guard(() => asked++);
		/** The phone's Back, which the app cannot stop. */
		const press = () => {
			fake.history.back();
			fake.arrive();
		};
		return { ...fake, press, asked: () => asked };
	}

	it("keeps Back in the app when no screen is open, each time", () => {
		const { press, asked, depth } = guarded();
		expect(depth()).toBe(1);

		press();
		press();

		expect(asked()).toBe(2);
		expect(depth()).toBe(1);
	});

	it("lets Back close the screens first", () => {
		const { back, press, asked, open, depth } = guarded();
		back.open("order");
		back.open("preview");

		press();
		press();
		expect(open()).toEqual([]);
		expect(asked()).toBe(0);
		expect(depth()).toBe(1);

		press();
		expect(asked()).toBe(1);
	});

	it("survives clear() and replace()", () => {
		const { back, arrive, press, asked, open, depth } = guarded();
		back.open("pick");
		back.open("notes");
		back.replace("sent");
		arrive();
		expect(open()).toEqual(["sent"]);
		back.clear();
		arrive();
		expect(depth()).toBe(1);

		press();
		expect(asked()).toBe(1);
		expect(open()).toEqual([]);
	});

	it.each([
		["one screen", ["order"]],
		["two screens", ["order", "preview"]],
	])("stays when everything is closed during a close, with %s", (_, stack) => {
		const { back, arrive, press, asked, open, depth } = guarded();
		for (const screen of stack) back.open(screen);

		back.close();
		back.clear();
		arrive();
		expect(open()).toEqual([]);
		expect(depth()).toBe(1);
		expect(asked()).toBe(0);

		press();
		expect(asked()).toBe(1);
	});

	it("is taken away, after which Back works as before", () => {
		const { back, arrive, depth } = guarded();

		back.guard(null);
		arrive();

		expect(depth()).toBe(0);
	});

	it("waits for the screens to close before it comes or goes", () => {
		const { back, arrive, press, asked, open, depth } = guarded();
		back.open("order");
		back.guard(null);
		arrive();
		expect(open()).toEqual(["order"]);
		expect(depth()).toBe(2);

		press();
		arrive();
		expect(open()).toEqual([]);
		expect(depth()).toBe(0);

		back.open("order");
		back.guard(() => {});
		press();
		expect(open()).toEqual([]);
		expect(depth()).toBe(1);
		expect(asked()).toBe(0);
	});
});

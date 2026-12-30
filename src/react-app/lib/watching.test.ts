import { describe, expect, it } from "vitest";
import {
	afterFailure,
	elementClips,
	linksAreOld,
	orderText,
	readMemory,
	relink,
	returnStart,
	returnFetches,
	seenMemory,
	sentText,
	toSendText,
	startAt,
	welcomeText,
	writeMemory,
	type Memory,
} from "./watching";

const ids = (from: number, to: number) =>
	Array.from({ length: to - from + 1 }, (_, i) => `clip-${from + i}`);
const MINUTE = 60_000;

describe("the three video elements", () => {
	const changed = (a: (number | null)[], b: (number | null)[]) =>
		a.filter((clip, i) => clip !== b[i]).length;

	it("hold the current clip and its neighbours, each always in the same element", () => {
		expect(elementClips(4, 10)).toEqual([3, 4, 5]);
		expect(elementClips(5, 10)).toEqual([6, 4, 5]);
	});

	it("change one element at most when moving by one, either way", () => {
		for (const count of [1, 2, 3, 7]) {
			// The last place is the end screen.
			for (let current = 0; current < count; current++) {
				const moved = changed(elementClips(current, count), elementClips(current + 1, count));
				expect(moved).toBeLessThanOrEqual(1);
			}
		}
		for (let current = 1; current < 6; current++) {
			expect(changed(elementClips(current, 8), elementClips(current + 1, 8))).toBe(1);
		}
	});

	it("are empty where there is no clip", () => {
		expect(elementClips(0, 0)).toEqual([null, null, null]);
		expect(elementClips(0, 1)).toEqual([0, null, null]);
		expect(elementClips(1, 1)).toEqual([0, null, null]);
		expect(elementClips(1, 2)).toEqual([0, 1, null]);
		expect(elementClips(2, 3)).toEqual([null, 1, 2]);
		expect(elementClips(3, 3)).toEqual([null, null, 2]);
	});
});

describe("where watching starts", () => {
	const pool = ids(1, 40);
	const stoppedAt12: Memory = { ids: pool, at: "clip-12" };

	it("is the first new clip, before the place where they stopped", () => {
		const withNew = [...ids(41, 50), ...pool];

		expect(startAt(stoppedAt12, withNew)).toEqual({ index: 0, kind: "new", count: 10 });
	});

	it("is the place where they stopped when nothing is new", () => {
		expect(startAt(stoppedAt12, pool)).toEqual({ index: 11, kind: "continue", count: 29 });
	});

	it("is the second new clip after leaving there", () => {
		const withNew = [...ids(41, 50), ...pool];

		expect(startAt({ ids: withNew, at: "clip-42" }, withNew)).toEqual({
			index: 1,
			kind: "continue",
			count: 49,
		});
	});

	it("is a new clip that lies in the middle of the pool", () => {
		const withNew = [...ids(1, 20), "clip-new", ...ids(21, 40)];

		expect(startAt(stoppedAt12, withNew)).toEqual({ index: 20, kind: "new", count: 1 });
	});

	it("is the next clip left of the remembered order when that one was deleted", () => {
		const left = pool.filter((id) => id !== "clip-12" && id !== "clip-13");

		expect(startAt(stoppedAt12, left)).toMatchObject({ index: 11, kind: "continue" });
		expect(left[11]).toBe("clip-14");
	});

	it("is the end when everything from there on was deleted, or they stopped at the end", () => {
		expect(startAt(stoppedAt12, ids(1, 11))).toMatchObject({ index: 11, kind: "end" });
		expect(startAt({ ids: pool, at: null }, pool)).toMatchObject({ index: 40, kind: "end" });
		expect(startAt({ ids: pool, at: null }, [...pool, "clip-new"])).toMatchObject({
			index: 40,
			kind: "new",
		});
	});

	it("is the first clip when nothing readable is remembered", () => {
		for (const text of [null, "", "nonsense", "null", "[]", '{"ids":"a","at":null}', '{"ids":[1],"at":null}', '{"ids":[]}']) {
			expect(startAt(readMemory(text), pool)).toEqual({ index: 0, kind: "first", count: 40 });
		}
	});

	it("reads back what was written", () => {
		expect(readMemory(writeMemory(stoppedAt12))).toEqual(stoppedAt12);
		expect(readMemory(writeMemory({ ids: [], at: null }))).toEqual({ ids: [], at: null });
	});
});

describe("coming back to an open page", () => {
	const seen: Memory = { ids: ids(1, 3), at: null };

	it("fetches the list after 5 minutes hidden, and not sooner", () => {
		expect(returnFetches(5 * MINUTE - 1)).toBe(false);
		expect(returnFetches(5 * MINUTE)).toBe(true);
	});

	it("shows the welcome only when there are new clips", () => {
		expect(returnStart(seen, ids(1, 3), ids(1, 3))).toBeNull();
		expect(returnStart(seen, ids(1, 3), ids(1, 2))).toBeNull();
		expect(returnStart(seen, ids(1, 3), ["clip-4", ...ids(1, 3)])).toEqual({
			index: 0,
			kind: "new",
			count: 1,
		});
	});

	it("keeps clips new that were only on the welcome when the app was closed", () => {
		// Nothing is written before "Oglądaj", so the memory still holds the old pool.
		const withNew = ["clip-4", ...ids(1, 3)];

		expect(returnStart(seen, withNew, withNew)).toMatchObject({ kind: "new" });
		expect(startAt(seen, withNew)).toMatchObject({ kind: "new" });
	});

	it("welcomes the first clips to an empty pool, and nobody who has not watched yet twice", () => {
		expect(returnStart(null, [], ids(1, 2))).toEqual({ index: 0, kind: "first", count: 2 });
		expect(returnStart(null, ids(1, 2), ids(1, 2))).toBeNull();
		expect(returnStart(null, [], [])).toBeNull();
	});
});

describe("a list fetched again while watching", () => {
	const clip = (id: string, version: number) => ({
		id,
		url: `${id}?${version}`,
		picture: `${id}.jpg?${version}`,
		marked: false,
		inReel: false,
		watched: false,
		note: "",
	});
	const watched = [clip("a", 1), clip("b", 1), clip("c", 1)];

	it("only gives new links, and names the clips that are gone", () => {
		const fetched = [clip("new", 2), clip("c", 2), clip("a", 2)];

		expect(relink(watched, fetched)).toEqual({
			clips: [clip("a", 2), clip("b", 1), clip("c", 2)],
			gone: ["b"],
		});
	});
});

describe("limits", () => {
	it("keeps links of 50 minutes and not older ones", () => {
		expect(linksAreOld(1000, 1000 + 50 * MINUTE)).toBe(false);
		expect(linksAreOld(1000, 1000 + 50 * MINUTE + 1)).toBe(true);
	});

	it("retries the first failure by itself and shows the second", () => {
		expect(afterFailure(undefined, 5_000)).toBe("retry");
		expect(afterFailure(5_000, 5_100)).toBe("show");
	});

	it("shows a clip that plays for a while and breaks again, and forgets a failure after 10 minutes", () => {
		expect(afterFailure(0, 60_000)).toBe("show");
		expect(afterFailure(0, 10 * 60_000)).toBe("show");
		expect(afterFailure(0, 10 * 60_000 + 1)).toBe("retry");
	});
});

describe("the welcome's words", () => {
	it.each([
		[1, "Masz 1 klip do obejrzenia", "Masz 1 nowy klip", "Został 1 klip do obejrzenia"],
		[2, "Masz 2 klipy do obejrzenia", "Masz 2 nowe klipy", "Zostały 2 klipy do obejrzenia"],
		[5, "Masz 5 klipów do obejrzenia", "Masz 5 nowych klipów", "Zostało 5 klipów do obejrzenia"],
		[12, "Masz 12 klipów do obejrzenia", "Masz 12 nowych klipów", "Zostało 12 klipów do obejrzenia"],
		[22, "Masz 22 klipy do obejrzenia", "Masz 22 nowe klipy", "Zostały 22 klipy do obejrzenia"],
		[25, "Masz 25 klipów do obejrzenia", "Masz 25 nowych klipów", "Zostało 25 klipów do obejrzenia"],
	])("has the right forms for %i", (count, first, fresh, left) => {
		expect(welcomeText("first", count)).toBe(first);
		expect(welcomeText("new", count)).toBe(fresh);
		expect(welcomeText("continue", count)).toBe(left);
	});
});

describe("saved clips in the welcome", () => {
	it.each([
		[1, "Masz 1 zapisany klip"],
		[2, "Masz 2 zapisane klipy"],
		[6, "Masz 6 zapisanych klipów"],
		[12, "Masz 12 zapisanych klipów"],
		[22, "Masz 22 zapisane klipy"],
		[25, "Masz 25 zapisanych klipów"],
	])("names %i saved clips when the footballer continues", (saved, text) => {
		expect(welcomeText("continue", 3, saved)).toBe(text);
	});

	it("leaves new clips first", () => {
		expect(welcomeText("new", 3, 6)).toBe("Masz 3 nowe klipy");
		expect(welcomeText("first", 3, 6)).toBe("Masz 3 klipy do obejrzenia");
		expect(welcomeText("continue", 3, 0)).toBe("Zostały 3 klipy do obejrzenia");
	});
});

describe("starting from the beginning", () => {
	it("takes the list in as seen, so only later clips are new", () => {
		const memory = seenMemory(["a", "b", "c"], "a");

		expect(startAt(memory, ["a", "b", "c"]).kind).toBe("continue");
		expect(startAt(memory, ["d", "a", "b", "c"])).toEqual({ index: 0, kind: "new", count: 1 });
	});
});

describe("the texts of a reel", () => {
	it.each([
		[1, "1 klip do montażu", "1 klip poszedł do montażu"],
		[2, "2 klipy do montażu", "2 klipy poszły do montażu"],
		[5, "5 klipów do montażu", "5 klipów poszło do montażu"],
		[12, "12 klipów do montażu", "12 klipów poszło do montażu"],
		[22, "22 klipy do montażu", "22 klipy poszły do montażu"],
		[25, "25 klipów do montażu", "25 klipów poszło do montażu"],
	])("count %i clips", (count, waiting, sent) => {
		expect(toSendText(count)).toBe(waiting);
		expect(sentText(count)).toBe(sent);
	});
});

describe("orderText", () => {
	it.each([
		[1, "1 klip"],
		[2, "2 klipy"],
		[5, "5 klipów"],
		[12, "12 klipów"],
		[22, "22 klipy"],
	])("says for %i clips whether the order waits", (count, clips) => {
		expect(orderText(count, false)).toBe(`${clips}, do montażu`);
		expect(orderText(count, true)).toBe(`${clips}, rolka gotowa`);
	});
});

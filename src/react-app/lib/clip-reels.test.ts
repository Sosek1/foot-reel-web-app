import { describe, expect, it } from "vitest";
import { clipReels, usedText } from "./clip-reels";

const december = { id: "a", createdAt: "2026-12-27T12:00:00+00:00" };
const january = { id: "b", createdAt: "2027-01-03T12:00:00+00:00" };
const order = (reel: typeof december, clipIds: string[]) => ({ ...reel, clipIds });

describe("the reels of a clip", () => {
	it("counts an order known both from the list and from a send once", () => {
		const listed = [{ id: "clip", inReel: true, reels: [december] }];

		expect(clipReels(listed, [order(december, ["clip"])]).get("clip")).toEqual([december]);
	});

	it("adds the orders the list does not know yet, newest first", () => {
		const listed = [{ id: "clip", inReel: true, reels: [december] }];
		const reels = clipReels(listed, [order(january, ["clip", "other"])]);

		expect(reels.get("clip")).toEqual([january, december]);
		expect(reels.get("other")).toEqual([january]);
	});

	it("holds only the clips that are in a reel", () => {
		const listed = [{ id: "unused", inReel: false, reels: [] }];

		expect([...clipReels(listed, [])]).toEqual([]);
	});

	it("keeps a clip that an older answer only marks as used", () => {
		expect(clipReels([{ id: "clip", inReel: true }], []).get("clip")).toEqual([]);
	});

	it("is put into words for none, one and two", () => {
		expect(usedText([])).toBe("W rolce");
		expect(usedText([december])).toBe("W rolce z 27 grudnia");
		expect(usedText([january, december])).toBe("W 2 rolkach");
	});
});

import { describe, expect, it } from "vitest";
import { library } from "./library.ts";

const pool = ["new", "watched", "saved", "used", "both", "later"].map((id) => ({ id }));
const marks = {
	watched: new Set(["watched"]),
	saved: new Set(["saved", "both"]),
	inReel: new Set(["used", "both"]),
};
const ids = (clips: { id: string }[]) => clips.map(({ id }) => id);

describe("the filters", () => {
	it("keeps a clip that is saved and in a reel in both, and out of the new ones", () => {
		const shown = library(pool, marks);
		expect(ids(shown.saved)).toEqual(["saved", "both"]);
		expect(ids(shown.inReel)).toEqual(["used", "both"]);
		expect(ids(shown.new)).toEqual(["new", "later"]);
	});

	it("shows a watched clip that is neither saved nor used only among all", () => {
		const shown = library(pool, marks);
		for (const filter of ["new", "saved", "inReel"] as const) {
			expect(ids(shown[filter])).not.toContain("watched");
		}
		expect(ids(shown.all)).toContain("watched");
	});

	it("keeps the pool's order", () => {
		const reversed = [...pool].reverse();
		expect(ids(library(reversed, marks).all)).toEqual(ids(reversed));
		expect(ids(library(reversed, marks).new)).toEqual(["later", "new"]);
	});
});

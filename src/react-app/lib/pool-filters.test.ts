import { describe, expect, it } from "vitest";
import type { PoolClip } from "./api.ts";
import { poolView, tileName } from "./pool-filters.ts";

const clip = (id: string, states: Partial<PoolClip> = {}): PoolClip => ({
	id,
	name: `${id}.mp4`,
	size: 1,
	createdAt: "2026-01-01T00:00:00+00:00",
	removedAt: null,
	picture: `${id}.jpg`,
	marked: false,
	inReel: false,
	watched: false,
	note: "",
	...states,
});
const GONE = { removedAt: "2026-02-01T00:00:00+00:00" };

const pool = [
	clip("new"),
	clip("noted", { note: "raz" }),
	clip("watched", { watched: true }),
	// Saved without a view having been recorded.
	clip("saved", { marked: true }),
	clip("used", { inReel: true, watched: true }),
	clip("both", { marked: true, inReel: true }),
	clip("gone", GONE),
	clip("gone-all", { ...GONE, marked: true, inReel: true, note: "raz" }),
];
const ids = (clips: PoolClip[]) => clips.map(({ id }) => id);
const shown = (filter: Parameters<typeof poolView>[1], clips = pool) =>
	ids(poolView(clips, filter).clips);

describe("what each filter holds", () => {
	it("leaves removed clips out of new, saved and in reels, and keeps the order", () => {
		expect(shown("new")).toEqual(["new", "noted"]);
		expect(shown("saved")).toEqual(["saved", "both"]);
		expect(shown("inReel")).toEqual(["used", "both"]);
	});

	it("shows every clip under all, the removed ones too", () => {
		expect(shown("all")).toEqual(ids(pool));
		expect(shown("all", [...pool].reverse())).toEqual(ids(pool).reverse());
	});

	it("has no buttons and shows all when every clip is removed", () => {
		const gone = [clip("a", GONE), clip("b", { ...GONE, marked: true })];

		expect(poolView(gone, "saved")).toMatchObject({ buttons: false, filter: "all", empty: null });
		expect(shown("saved", gone)).toEqual(["a", "b"]);
	});

	it("has the buttons while one clip is not removed", () => {
		expect(poolView([clip("a"), clip("b", GONE)], "saved")).toMatchObject({
			buttons: true,
			filter: "saved",
		});
	});
});

describe("the text for nothing to show", () => {
	it("says so when there are no clips at all, whatever was chosen", () => {
		expect(poolView([], "inReel")).toEqual({
			buttons: false,
			filter: "all",
			clips: [],
			empty: "Ten piłkarz nie ma jeszcze klipów.",
		});
	});

	it.each([
		["new", "Wszystkie klipy są już obejrzane."],
		["saved", "Piłkarz nie ma zapisanych klipów."],
		["inReel", "Żaden klip nie trafił jeszcze do rolki."],
	] as const)("names the empty %s filter", (filter, text) => {
		expect(poolView([clip("a", { watched: true })], filter).empty).toBe(text);
	});

	it("is absent when there is something to show", () => {
		expect(poolView(pool, "saved").empty).toBeNull();
	});
});

describe("a tile's spoken name", () => {
	it("is the preview of the file", () => {
		expect(tileName(clip("01", { watched: true }))).toBe("Podgląd: 01.mp4");
	});

	it("adds every state that is true", () => {
		expect(tileName(clip("01", { marked: true, inReel: true, note: "raz", ...GONE }))).toBe(
			"Podgląd: 01.mp4, zapisany, w rolce, z notatką, usunięty przez piłkarza",
		);
		expect(tileName(clip("01", { inReel: true }))).toBe("Podgląd: 01.mp4, w rolce");
	});
});

import { describe, expect, it } from "vitest";
import { videoFit } from "./video-fit";

const upright = { width: 1080, height: 1920 };
const box = (width: number, height: number) => ({ width, height });

describe("how a clip sits on the screen", () => {
	it.each([
		[390, 844, "cover"],
		[360, 800, "cover"],
		[360, 640, "cover"],
		[390, 664, "cover"],
		[393, 659, "cover"],
		[360, 860, "contain"],
		[430, 360, "contain"],
	])("puts a 9:16 clip in %ix%i as %s", (width, height, fit) => {
		expect(videoFit(upright, box(width, height))).toBe(fit);
	});

	it.each([
		["1920x1080", box(1920, 1080)],
		["1080x1350", box(1080, 1350)],
	])("keeps a clip of %s whole", (_, clip) => {
		expect(videoFit(clip, box(390, 844))).toBe("contain");
		expect(videoFit(clip, clip)).toBe("contain");
	});

	it("keeps the clip whole while a size is not known", () => {
		for (const unknown of [box(0, 0), box(0, 1920), box(1080, 0), box(NaN, NaN)]) {
			expect(videoFit(unknown, box(390, 844))).toBe("contain");
			expect(videoFit(upright, unknown)).toBe("contain");
		}
	});
});

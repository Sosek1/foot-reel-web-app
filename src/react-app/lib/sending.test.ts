import { describe, expect, it } from "vitest";
import { MAX_SIZE, takeDrop } from "./sending.ts";

const file = (name: string, size = 100) => ({ name, size }) as File;

describe("a drop on the reel's place", () => {
	it("means nothing without a file", () => {
		expect(takeDrop([])).toBeNull();
	});

	it("takes one good file", () => {
		const reel = file("rolka.MP4", MAX_SIZE);
		expect(takeDrop([reel])).toEqual({ file: reel });
	});

	it.each([
		[file("rolka.mov"), "To nie jest plik .mp4"],
		[file("rolka.mp4", 0), "Pusty plik"],
		[file("rolka.mp4", MAX_SIZE + 1), "Większy niż 100 MB"],
	])("says why %o is not taken", (bad, refusal) => {
		expect(takeDrop([bad])).toEqual({ refusal });
	});

	it("takes none of several files, also when each would fit", () => {
		expect(takeDrop([file("a.mp4"), file("b.mp4")])).toEqual({ refusal: "Upuść jeden plik." });
	});
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiResult } from "./api.ts";
import {
	canShareFiles,
	createReelSave,
	MAX_SHARED_SIZE,
	saveWay,
	type ReelDownload,
	type ReelSave,
	type ReelSaveSteps,
} from "./reel-save.ts";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Mobile/15E148 Safari/604.1";
const IPAD = "Mozilla/5.0 (iPad; CPU OS 12_2 like Mac OS X) Mobile/15E148";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/17.4 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) Chrome/126.0 Mobile Safari/537.36";
const IN_APP = `${ANDROID} [FB_IAB/Orca-Android;]`;

type File = { size: number };

const link = (changed: Partial<ReelDownload> = {}): ReelDownload => ({
	id: "reel-1",
	url: "https://r2.test/secret-link",
	name: "rolka-2026-02-01.mp4",
	size: 10,
	...changed,
});
const ok = <T>(data: T): ApiResult<T> => ({ ok: true, data });
const fail = <T>(status: number): ApiResult<T> => ({ ok: false, status, error: "x" });
const refusal = (name: string) => Object.assign(new Error("no"), { name });

function make(replaced: Partial<ReelSaveSteps<File>> = {}, { apple = false, size = 10 } = {}) {
	const steps = {
		link: vi.fn<ReelSaveSteps<File>["link"]>(async () => ok(link({ size }))),
		read: vi.fn<ReelSaveSteps<File>["read"]>(async () => ({ size })),
		share: vi.fn<ReelSaveSteps<File>["share"]>(async () => {}),
		save: vi.fn<ReelSaveSteps<File>["save"]>(),
		tapCounts: vi.fn<ReelSaveSteps<File>["tapCounts"]>(() => true),
		gone: vi.fn(),
		refused: vi.fn(),
		...replaced,
	};
	const seen: ReelSave[] = [];
	const save = createReelSave<File>({ reelId: "reel-1", apple }, steps, (now) => seen.push(now));
	const state = () => save.current().state;
	return { steps, save, state, seen };
}

/** A promise that the test settles. */
function held<T>() {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((yes, no) => {
		resolve = yes;
		reject = no;
	});
	return { promise, resolve, reject };
}

const tick = () => vi.advanceTimersByTimeAsync(0);

let logged: string[];
beforeEach(() => {
	vi.useFakeTimers();
	logged = [];
	for (const method of ["log", "warn", "error"] as const) {
		vi.spyOn(console, method).mockImplementation((...parts: unknown[]) => {
			logged.push(parts.map(String).join(" "));
		});
	}
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe("which way for which device", () => {
	it.each([
		["an iPhone", IPHONE, 5, true, "apple", "apple"],
		["an iPad", IPAD, 5, true, "apple", "apple"],
		["an iPad saying it is a Mac", MAC, 5, true, "apple", "apple"],
		["a Mac that shares", MAC, 0, true, "both", "computer"],
		["a Mac that does not", MAC, 0, false, "download", "computer"],
		["an Android that shares", ANDROID, 5, true, "both", "phone"],
		["an Android that does not", ANDROID, 5, false, "download", "phone"],
		["an in-app browser", IN_APP, 5, false, "download", "phone"],
		["an old iPhone", IPHONE, 5, false, "download", "apple"],
	])("%s", (_, agent, touches, shares, way, device) => {
		expect(saveWay(agent, touches, shares)).toEqual({ way, device });
	});

	it("asks the browser about an empty .mp4 file, and takes any trouble as no", () => {
		const canShare = vi.fn<(data: { files: globalThis.File[] }) => boolean>(() => true);
		expect(canShareFiles({ canShare })).toBe(true);
		const [file] = canShare.mock.calls[0][0].files;
		expect([file.type, file.size, file.name.endsWith(".mp4")]).toEqual(["video/mp4", 0, true]);
		expect(canShareFiles({})).toBe(false);
		const throwing = () => {
			throw new Error("no");
		};
		expect(canShareFiles({ canShare: throwing })).toBe(false);
	});
});

describe("sharing", () => {
	it("fetches only after a tap, shows how far it is, then shares", async () => {
		const file = held<File>();
		const { save, steps, seen } = make({
			read: vi.fn(async (_link, onBytes) => {
				onBytes(4);
				return file.promise;
			}),
		});
		expect(steps.link).not.toHaveBeenCalled();

		const done = save.share();
		await tick();
		expect(save.current()).toEqual({ state: "fetching", percent: 40 });
		expect(steps.share).not.toHaveBeenCalled();
		file.resolve({ size: 10 });
		await done;

		expect(steps.share).toHaveBeenCalledWith({ size: 10 });
		expect(seen.map((now) => now.state)).toContain("sharing");
		expect(save.current().state).toBe("idle");
	});

	it("shares a fetched file at once, without the network", async () => {
		const { save, steps } = make();
		await save.share();
		void save.share();
		// Nothing was awaited: the browser only allows this inside the tap.
		expect(steps.share).toHaveBeenCalledTimes(2);
		expect(steps.link).toHaveBeenCalledTimes(1);
		expect(steps.read).toHaveBeenCalledTimes(1);
	});

	it.each([
		["the tap no longer counts", { tapCounts: () => false }],
		[
			"the browser says so right after the fetch",
			{ share: vi.fn().mockRejectedValueOnce(refusal("NotAllowedError")).mockResolvedValue(undefined) },
		],
	])("asks for one more tap when %s", async (_, replaced) => {
		const { save, steps, state } = make(replaced);
		await save.share();
		expect(state()).toBe("ready");
		await save.share();
		expect(state()).toBe("idle");
		expect(steps.share).toHaveBeenLastCalledWith({ size: 10 });
		expect(steps.read).toHaveBeenCalledTimes(1);
	});

	it("shares exactly 50 MiB", async () => {
		const { save, steps } = make({}, { size: MAX_SHARED_SIZE });
		await save.share();
		expect(MAX_SHARED_SIZE).toBe(52_428_800);
		expect(steps.share).toHaveBeenCalled();
	});

	it("fetches nothing larger outside Apple devices", async () => {
		const { save, steps, state } = make({}, { size: MAX_SHARED_SIZE + 1 });
		await save.share();
		expect(state()).toBe("too_big");
		expect(steps.read).not.toHaveBeenCalled();
		await save.download();
		expect(state()).toBe("started");
	});

	it("shares a larger one on Apple devices", async () => {
		const { save, steps } = make({}, { apple: true, size: MAX_SHARED_SIZE + 1 });
		await save.share();
		expect(steps.share).toHaveBeenCalled();
	});

	it("says nothing when the share is cancelled", async () => {
		const share = vi.fn().mockRejectedValue(refusal("AbortError"));
		const { save, state } = make({ share });
		await save.share();
		expect(state()).toBe("idle");
	});

	it.each(["NotAllowedError", "DataError"])(
		"fails on %s from a fresh tap, and keeps the file",
		async (name) => {
			const error = Object.assign(new Error("secret-link rolka-2026-02-01.mp4"), { name });
			const share = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(error);
			const { save, steps } = make({ share });
			await save.share();
			await save.share();
			expect(save.current()).toEqual({ state: "failed", action: "share" });
			expect(logged.join("\n")).not.toMatch(/secret-link|rolka-/);
			await save.share();
			expect(steps.read).toHaveBeenCalledTimes(1);
		},
	);

	it("fails when the file stops arriving", async () => {
		const { save, steps } = make({ read: () => new Promise(() => {}) });
		const done = save.share();
		await vi.advanceTimersByTimeAsync(60_000);
		await done;
		expect(save.current()).toEqual({ state: "failed", action: "share" });
		expect(steps.share).not.toHaveBeenCalled();
	});

	it.each([
		["shorter than it should be", async () => ({ size: 9 })],
		["refused by the bucket", async () => null],
		[
			"cut off",
			async () => {
				throw new TypeError("https://r2.test/secret-link rolka-2026-02-01.mp4");
			},
		],
	])("fails when the file is %s, and logs no name or link", async (_, read) => {
		const { save, steps } = make({ read });
		await save.share();
		expect(save.current()).toEqual({ state: "failed", action: "share" });
		expect(steps.share).not.toHaveBeenCalled();
		expect(logged.join("\n")).not.toMatch(/secret-link|rolka-/);
	});

	it("is not locked by a share that never ends", async () => {
		const first = held<void>();
		const share = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(undefined);
		const { save, steps, state } = make({ share });
		void save.share();
		await tick();
		expect(state()).toBe("sharing");

		await save.share();
		expect(share).toHaveBeenCalledTimes(2);
		expect(state()).toBe("idle");
		await save.download();
		expect(steps.save).toHaveBeenCalled();

		first.reject(refusal("DataError"));
		await tick();
		expect(state()).toBe("started");
	});

	it("can download while the window is still open", async () => {
		const { save, steps, state } = make({ share: vi.fn(() => new Promise<void>(() => {})) });
		void save.share();
		await tick();
		expect(state()).toBe("sharing");
		await save.download();
		expect(steps.save).toHaveBeenCalledTimes(1);
		expect(state()).toBe("started");
	});

	it("says nothing about a share that ends after leaving", async () => {
		const window = held<void>();
		const { save, seen } = make({ share: vi.fn(() => window.promise) });
		void save.share();
		await tick();
		save.stop();
		const changes = seen.length;
		window.reject(refusal("DataError"));
		await tick();
		expect(seen.length).toBe(changes);
	});

	it("fetches nothing when cancelled before the link comes, and starts anew after", async () => {
		const answer = held<ApiResult<ReelDownload>>();
		const first = vi.fn(async () => ok(link())).mockReturnValueOnce(answer.promise);
		const { save, steps } = make({ link: first });
		const done = save.share();
		save.cancel();
		answer.resolve(ok(link()));
		await done;
		expect(steps.read).not.toHaveBeenCalled();
		await save.share();
		expect(steps.read).toHaveBeenCalledTimes(1);
		expect(steps.share).toHaveBeenCalledTimes(1);
	});

	it("fails a second share the browser refuses, and can still download", async () => {
		const share = vi
			.fn()
			.mockReturnValueOnce(new Promise(() => {}))
			.mockRejectedValue(refusal("InvalidStateError"));
		const { save, state } = make({ share });
		void save.share();
		await tick();
		await save.share();
		expect(save.current()).toEqual({ state: "failed", action: "share" });
		await save.download();
		expect(state()).toBe("started");
	});

	it("ignores a second tap while it fetches", async () => {
		const file = held<File>();
		const { save, steps } = make({ read: vi.fn(() => file.promise) });
		void save.share();
		await tick();
		await save.share();
		await save.download();
		expect(steps.link).toHaveBeenCalledTimes(1);
		expect(steps.save).not.toHaveBeenCalled();
	});

	it.each(["cancel", "stop"] as const)("shares nothing after %s()", async (how) => {
		const file = held<File>();
		let signal: AbortSignal | undefined;
		const { save, steps, seen, state } = make({
			read: vi.fn(async (_link, _onBytes, given) => {
				signal = given;
				return file.promise;
			}),
		});
		const done = save.share();
		await tick();
		save[how]();
		expect(signal?.aborted).toBe(true);
		const changes = seen.length;
		file.resolve({ size: 10 });
		await done;
		expect(steps.share).not.toHaveBeenCalled();
		expect(seen.length).toBe(changes);
		if (how === "cancel") expect(state()).toBe("idle");
	});

	it("does nothing once stopped", async () => {
		const { save, steps } = make();
		await save.share();
		save.stop();
		await save.share();
		await save.download();
		expect(steps.share).toHaveBeenCalledTimes(1);
		expect(steps.save).not.toHaveBeenCalled();
	});
});

describe("downloading", () => {
	it("hands the link to the browser and fetches no file", async () => {
		const { save, steps, state } = make();
		await save.download();
		expect(steps.save).toHaveBeenCalledWith("https://r2.test/secret-link");
		expect(steps.read).not.toHaveBeenCalled();
		expect(state()).toBe("started");
	});

	it.each([0, 503])("fails on %s and repeats nothing by itself", async (status) => {
		const link = vi.fn(async () => fail<ReelDownload>(status));
		const { save } = make({ link });
		await save.download();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(save.current()).toEqual({ state: "failed", action: "download" });
		expect(link).toHaveBeenCalledTimes(1);
	});
});

describe("a link that says no", () => {
	it.each(["share", "download"] as const)("on %s reports a reel that is gone", async (action) => {
		for (const answer of [fail<ReelDownload>(404), ok(link({ id: "reel-2" }))]) {
			const { save, steps, state } = make({ link: async () => answer });
			await save[action]();
			expect(steps.gone).toHaveBeenCalledTimes(1);
			expect(steps.read).not.toHaveBeenCalled();
			expect(steps.save).not.toHaveBeenCalled();
			expect(state()).toBe("idle");
		}
	});

	it.each([401, 403])("reports %s as elsewhere", async (status) => {
		const answer = fail<ReelDownload>(status);
		const { save, steps, state } = make({ link: async () => answer });
		await save.download();
		expect(steps.refused).toHaveBeenCalledWith(answer);
		expect(state()).toBe("idle");
	});
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiResult } from "./api.ts";
import {
	createUpload,
	MAX_SIZE,
	type PreparedUpload,
	type UploadItem,
	type UploadSteps,
} from "./upload.ts";

type File = { name: string; size: number };

const file = (name: string, size = 10): File => ({ name, size });
const ok = <T>(data: T): ApiResult<T> => ({ ok: true, data });
const fail = <T>(status: number, error: string): ApiResult<T> => ({ ok: false, status, error });

/** Steps that succeed at once; each test replaces the ones it cares about. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
function fakeSteps<R extends Partial<UploadSteps<File>> = {}>(replaced: R = {} as R) {
	return {
		hash: vi.fn(async ({ name }: File) => `hash of ${name}`),
		prepare: vi.fn(async (input: { name: string }) =>
			ok({
				id: `id of ${input.name}`,
				url: `url of ${input.name}`,
				pictureUrl: `picture url of ${input.name}`,
			}),
		),
		send: vi.fn<UploadSteps<File>["send"]>(async () => true),
		picture: vi.fn<UploadSteps<File>["picture"]>(async () => true),
		confirm: vi.fn<UploadSteps<File>["confirm"]>(async () => ok({})),
		remove: vi.fn<UploadSteps<File>["remove"]>(async () => ok(null)),
		refused: vi.fn(),
		...replaced,
	};
}

function start<S extends UploadSteps<File> = ReturnType<typeof fakeSteps>>(
	files: File[],
	steps: S = fakeSteps() as unknown as S,
) {
	let items: UploadItem[] = [];
	let batches = 0;
	const upload = createUpload<File>(
		steps,
		(changed) => {
			items = changed;
		},
		() => `batch-${++batches}`,
	);
	const done = upload.add(files) || Promise.resolve();
	const states = () => items.map(({ state }) => state);
	/** The list's own ID of the file in this place. */
	const id = (index: number) => items[index]!.id;
	/** Once every file has arrived, sends them all. */
	const sent = () => done.then(() => upload.publish());
	return { upload, done, sent, steps, states, id, items: () => items };
}

/** A step held open until the test lets it go. */
function gate<T>() {
	const waiting: ((value: T) => void)[] = [];
	let most = 0;
	const step = () =>
		new Promise<T>((resolve) => {
			waiting.push(resolve);
			most = Math.max(most, waiting.length);
		});
	const release = (value: T) => waiting.shift()?.(value);
	return { step, release, waiting, most: () => most };
}

const settle = () => vi.advanceTimersByTimeAsync(0);
const names = (count: number) => Array.from({ length: count }, (_, i) => file(`${i}.mp4`));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("the upload queue", () => {
	it("takes each file through the five steps and counts it as added", async () => {
		const { sent, steps, states } = start([file("a.mp4", 5)]);
		await sent();

		expect(states()).toEqual(["added"]);
		expect(steps.prepare).toHaveBeenCalledWith({ name: "a.mp4", size: 5, sha256: "hash of a.mp4" });
		expect(steps.send.mock.calls[0]?.[0]).toBe("url of a.mp4");
		expect(steps.confirm).toHaveBeenCalledWith("id of a.mp4", {
			name: "a.mp4",
			sha256: "hash of a.mp4",
			batchId: "batch-1",
		});
	});

	it("has at most three files in progress", async () => {
		const sending = gate<boolean>();
		const { sent, states } = start(names(7), fakeSteps({ send: vi.fn(sending.step) }));
		await settle();

		expect(states().filter((state) => state === "sending")).toHaveLength(3);
		expect(states().filter((state) => state === "waiting")).toHaveLength(4);
		while (sending.waiting.length > 0) {
			sending.release(true);
			await settle();
		}
		await sent();
		expect(sending.most()).toBe(3);
		expect(states()).toEqual(Array(7).fill("added"));
	});

	it("hashes one file at a time", async () => {
		const hashing = gate<string>();
		const { done } = start(names(4), fakeSteps({ hash: vi.fn(hashing.step) }));
		for (let i = 0; i < 4; i++) {
			await settle();
			hashing.release(`hash ${i}`);
		}
		await done;
		expect(hashing.most()).toBe(1);
	});

	it("reports how much of a file was sent", async () => {
		const sending = gate<boolean>();
		let progress: (percent: number) => void = () => {};
		const { items } = start(
			[file("a.mp4")],
			fakeSteps({
				send: vi.fn((_url, _file, onProgress) => {
					progress = onProgress;
					return sending.step();
				}),
			}),
		);
		await settle();
		progress(40);

		expect(items()[0]).toMatchObject({ state: "sending", percent: 40 });
	});

	it("lists files of a wrong type or size with the reason and uploads the rest", async () => {
		const { sent, steps, items } = start([
			file("a.mov"),
			file("big.mp4", MAX_SIZE + 1),
			file("empty.mp4", 0),
			file(`${"a".repeat(252)}.mp4`),
			file("fine.MP4", MAX_SIZE),
		]);
		await sent();

		expect(items().map(({ state, reason }) => [state, reason])).toEqual([
			["rejected", "type"],
			["rejected", "size"],
			["rejected", "empty"],
			["rejected", "name"],
			["added", undefined],
		]);
		expect(steps.hash).toHaveBeenCalledTimes(1);
	});

	it("skips a duplicate found at confirm", async () => {
		const steps = fakeSteps({ confirm: vi.fn(async () => fail<unknown>(409, "duplicate")) });
		const { sent, states } = start([file("a.mp4")], steps);
		await sent();

		expect(states()).toEqual(["skipped"]);
		expect(steps.confirm).toHaveBeenCalledTimes(1);
	});

	it("repeats an unclear confirmation up to three times, with pauses", async () => {
		const steps = fakeSteps({ confirm: vi.fn(async () => fail<unknown>(0, "network")) });
		const { sent, states } = start([file("a.mp4")], steps);
		const published = sent();
		await settle();
		expect(steps.confirm).toHaveBeenCalledTimes(1);

		await vi.advanceTimersByTimeAsync(10_000);
		await published;

		expect(steps.confirm).toHaveBeenCalledTimes(4);
		expect(states()).toEqual(["ready"]);
	});

	it("counts a confirmation that got through on a repeat", async () => {
		const confirm = vi
			.fn<UploadSteps<File>["confirm"]>()
			.mockResolvedValueOnce(fail(503, "storage_unavailable"))
			.mockResolvedValue(ok({}));
		const { sent, states } = start([file("a.mp4")], fakeSteps({ confirm }));
		const published = sent();
		await vi.advanceTimersByTimeAsync(10_000);
		await published;

		expect(states()).toEqual(["added"]);
		expect(confirm).toHaveBeenCalledTimes(2);
	});

	it("does not repeat a clear refusal", async () => {
		const steps = fakeSteps({ confirm: vi.fn(async () => fail<unknown>(422, "file_rejected")) });
		const { sent, states } = start([file("a.mp4")], steps);
		await sent();

		expect(states()).toEqual(["failed"]);
		expect(steps.confirm).toHaveBeenCalledTimes(1);
	});

	it("marks a file failed when a step fails, and goes on with the others", async () => {
		const send = vi.fn(async (url: string) => url !== "url of a.mp4");
		const hash = vi.fn(async ({ name }: File) => {
			if (name === "b.mp4") throw new Error("unreadable");
			return name;
		});
		const { sent, states } = start(
			[file("a.mp4"), file("b.mp4"), file("c.mp4")],
			fakeSteps({ send, hash }),
		);
		await sent();

		expect(states()).toEqual(["failed", "failed", "added"]);
	});

	it("repeats only the failed files, in the same batch", async () => {
		const send = vi.fn(async (url: string) => url !== "url of b.mp4");
		const steps = fakeSteps({ send });
		const { upload, done, id, states } = start([file("a.mp4"), file("b.mp4"), file("c.mov")], steps);
		await done;
		expect(states()).toEqual(["ready", "failed", "rejected"]);

		send.mockResolvedValue(true);
		steps.hash.mockClear();
		await upload.retry(id(1));
		await upload.publish();

		expect(states()).toEqual(["added", "added", "rejected"]);
		expect(steps.hash).toHaveBeenCalledTimes(1);
		expect(steps.confirm).toHaveBeenCalledWith(
			"id of b.mp4",
			expect.objectContaining({ batchId: "batch-1" }),
		);
	});

	it("aborts a file with no progress for 60 seconds and counts it as failed", async () => {
		let signal: AbortSignal | undefined;
		let progress: (percent: number) => void = () => {};
		const send = vi.fn((...[, , onProgress, given]: Parameters<UploadSteps<File>["send"]>) => {
			signal = given;
			progress = onProgress;
			return new Promise<boolean>(() => {});
		});
		const { done, states } = start([file("a.mp4")], fakeSteps({ send }));
		await vi.advanceTimersByTimeAsync(59_000);
		progress(10);
		await vi.advanceTimersByTimeAsync(59_000);
		expect(states()).toEqual(["sending"]);

		await vi.advanceTimersByTimeAsync(1_000);
		await done;

		expect(signal?.aborted).toBe(true);
		expect(states()).toEqual(["failed"]);
	});

	it("stops: sending is aborted and no further file or step begins", async () => {
		const signals: AbortSignal[] = [];
		const send = vi.fn((...[, , , signal]: Parameters<UploadSteps<File>["send"]>) => {
			signals.push(signal);
			return new Promise<boolean>(() => {});
		});
		const steps = fakeSteps({ send });
		const { upload, done } = start(names(5), steps);
		await settle();

		upload.stop();
		await done;

		expect(signals.map(({ aborted }) => aborted)).toEqual([true, true, true]);
		expect(steps.hash).toHaveBeenCalledTimes(3);
		expect(steps.confirm).not.toHaveBeenCalled();
	});

	it.each([401, 403])("stops and leaves when the server answers %i", async (status) => {
		const prepare = vi.fn(async () => fail<PreparedUpload>(status, "no"));
		const steps = fakeSteps({ prepare });
		const { done } = start(names(10), steps);
		await done;

		expect(steps.refused).toHaveBeenCalledTimes(1);
		expect(prepare.mock.calls.length).toBeLessThanOrEqual(3);
		expect(steps.send).not.toHaveBeenCalled();
	});
});

describe("pictures of clips", () => {
	const duplicate = () =>
		vi.fn(async () => ok<PreparedUpload>({ duplicate: true, pictureUrl: "old picture url" }));
	const without = (items: UploadItem[]) => items.map(({ noPicture }) => noPicture ?? false);

	it("sends a picture after the file has arrived and before it is confirmed", async () => {
		const order: string[] = [];
		const { sent, steps, items } = start(
			[file("a.mp4")],
			fakeSteps({
				send: vi.fn(async () => (order.push("send"), true)),
				picture: vi.fn(async () => (order.push("picture"), true)),
				confirm: vi.fn(async () => (order.push("confirm"), ok({}))),
			}),
		);
		await sent();

		expect(order).toEqual(["send", "picture", "confirm"]);
		expect(steps.picture.mock.calls).toHaveLength(1);
		expect(without(items())).toEqual([false]);
	});

	it("gives a picture to a file already in the pool, which stays skipped", async () => {
		const picture = vi.fn<UploadSteps<File>["picture"]>(async () => true);
		const { done, steps, states, items } = start(
			[file("a.mp4")],
			fakeSteps({ prepare: duplicate(), picture }),
		);
		await done;

		expect(states()).toEqual(["skipped"]);
		expect(picture.mock.calls[0]?.slice(0, 2)).toEqual(["old picture url", file("a.mp4")]);
		expect(steps.send).not.toHaveBeenCalled();
		expect(steps.confirm).not.toHaveBeenCalled();
		expect(without(items())).toEqual([false]);
	});

	it.each([
		["fails", async () => false],
		["throws", async () => Promise.reject(new Error("no frame"))],
	])("leaves the file added when the picture %s, and counts it", async (_, step) => {
		const { sent, states, items } = start([file("a.mp4")], fakeSteps({ picture: vi.fn(step) }));
		await sent();

		expect(states()).toEqual(["added"]);
		expect(without(items())).toEqual([true]);
	});

	it("counts a skipped file that got no picture", async () => {
		const { done, states, items } = start(
			[file("a.mp4")],
			fakeSteps({ prepare: duplicate(), picture: vi.fn(async () => false) }),
		);
		await done;

		expect(states()).toEqual(["skipped"]);
		expect(without(items())).toEqual([true]);
	});

	it("gives a picture 15 seconds, then stops it and goes on", async () => {
		let signal: AbortSignal | undefined;
		const picture = vi.fn((...[, , given]: Parameters<UploadSteps<File>["picture"]>) => {
			signal = given;
			return new Promise<boolean>(() => {});
		});
		const { sent, steps, states, items } = start([file("a.mp4")], fakeSteps({ picture }));
		await vi.advanceTimersByTimeAsync(14_999);
		expect(steps.confirm).not.toHaveBeenCalled();

		await vi.advanceTimersByTimeAsync(1);
		await sent();

		expect(signal?.aborted).toBe(true);
		expect(states()).toEqual(["added"]);
		expect(without(items())).toEqual([true]);
	});

	it("stops a picture with the upload, and confirms nothing", async () => {
		let signal: AbortSignal | undefined;
		const picture = vi.fn((...[, , given]: Parameters<UploadSteps<File>["picture"]>) => {
			signal = given;
			return new Promise<boolean>(() => {});
		});
		const { upload, done, steps } = start([file("a.mp4")], fakeSteps({ picture }));
		await settle();

		upload.stop();
		await done;

		expect(signal?.aborted).toBe(true);
		expect(steps.confirm).not.toHaveBeenCalled();
	});

	it("does not count a failed file as one without a picture", async () => {
		const { sent, states, items } = start(
			[file("a.mp4")],
			fakeSteps({
				picture: vi.fn(async () => false),
				confirm: vi.fn(async () => fail<unknown>(422, "file_rejected")),
			}),
		);
		await sent();

		expect(states()).toEqual(["failed"]);
		expect(without(items())).toEqual([false]);
	});
});

describe("sending what has arrived", () => {
	it("confirms nothing before publish, and then exactly the ready files, as one batch", async () => {
		const send = vi.fn(async (url: string) => url !== "url of b.mp4");
		const { upload, done, steps, states } = start(
			[file("a.mp4"), file("b.mp4"), file("c.mp4")],
			fakeSteps({ send }),
		);
		await done;
		expect(steps.confirm).not.toHaveBeenCalled();

		await upload.publish();
		expect(steps.confirm.mock.calls.map(([clip]) => clip).sort()).toEqual([
			"id of a.mp4",
			"id of c.mp4",
		]);
		expect(new Set(steps.confirm.mock.calls.map(([, input]) => input.batchId))).toEqual(
			new Set(["batch-1"]),
		);
		expect(states()).toEqual(["added", "failed", "added"]);
	});

	it("shows files as ready until they are published", async () => {
		const confirming = gate<ApiResult<unknown>>();
		const steps = fakeSteps({ confirm: vi.fn(confirming.step) });
		let items: UploadItem[] = [];
		const upload = createUpload<File>(steps, (changed) => (items = changed));
		await upload.add(names(5));
		expect(items.map(({ state }) => state)).toEqual(Array(5).fill("ready"));
		expect(steps.confirm).not.toHaveBeenCalled();

		const published = upload.publish();
		await settle();
		expect(items.filter(({ state }) => state === "publishing")).toHaveLength(3);
		while (confirming.waiting.length > 0) {
			confirming.release(ok({}));
			await settle();
		}
		await published;
		expect(confirming.most()).toBe(3);
		expect(items.map(({ state }) => state)).toEqual(Array(5).fill("added"));
	});

	it("does nothing while a file is on its way, or when none is ready", async () => {
		const sending = gate<boolean>();
		const send = vi.fn((url: string) =>
			url === "url of b.mp4" ? sending.step() : Promise.resolve(true),
		);
		const { upload, steps, states } = start([file("a.mp4"), file("b.mp4")], fakeSteps({ send }));
		await settle();
		expect(states()).toEqual(["ready", "sending"]);

		await upload.publish();

		expect(steps.confirm).not.toHaveBeenCalled();
		expect(states()).toEqual(["ready", "sending"]);
	});

	it("repeats only the confirmation of a file whose answer was unclear, in the same batch", async () => {
		const confirm = vi
			.fn<UploadSteps<File>["confirm"]>()
			.mockResolvedValue(fail(0, "network"));
		const { upload, sent, steps, states, items } = start(
			[file("a.mp4")],
			fakeSteps({ confirm }),
		);
		const published = sent();
		await vi.advanceTimersByTimeAsync(10_000);
		await published;
		expect(states()).toEqual(["ready"]);
		expect(items()[0]?.unclear).toBe(true);

		confirm.mockResolvedValue(ok({}));
		await upload.publish();

		expect(states()).toEqual(["added"]);
		expect(items()[0]?.unclear).toBe(false);
		expect(steps.send).toHaveBeenCalledTimes(1);
		expect(confirm.mock.calls[confirm.mock.calls.length - 1]?.[1].batchId).toBe("batch-1");
	});

	it("starts a new batch after a completed sending", async () => {
		const { upload, sent, steps } = start([file("a.mp4")]);
		await sent();
		await upload.add([file("b.mp4")]);
		await upload.publish();

		expect(steps.confirm.mock.calls.map(([, input]) => input.batchId)).toEqual([
			"batch-1",
			"batch-2",
		]);
	});

	it("makes a clearly refused file failed, and sends it with the others when retried", async () => {
		const confirm = vi
			.fn<UploadSteps<File>["confirm"]>()
			.mockResolvedValueOnce(fail(422, "file_rejected"))
			.mockResolvedValue(ok({}));
		const { upload, sent, id, states } = start([file("a.mp4")], fakeSteps({ confirm }));
		await sent();
		expect(states()).toEqual(["failed"]);

		await upload.retry(id(0));
		await upload.add([file("b.mp4")]);
		await upload.publish();

		expect(states()).toEqual(["added", "added"]);
	});
});

describe("a list that grows and shrinks", () => {
	it("uploads a file added during a run", async () => {
		const sending = gate<boolean>();
		const { upload, done, states } = start(names(3), fakeSteps({ send: vi.fn(sending.step) }));
		await settle();
		const more = upload.add([file("late.mp4")]);
		expect(states()).toEqual(["sending", "sending", "sending", "waiting"]);

		for (let i = 0; i < 4; i++) {
			await settle();
			sending.release(true);
		}
		await Promise.all([done, more]);

		expect(states()).toEqual(Array(4).fill("ready"));
		expect(sending.most()).toBe(3);
	});

	it("takes none of the new files past 100 in the list, and says so", async () => {
		const { upload, done, items } = start(names(99));
		await done;

		expect(upload.add([file("x.mp4"), file("y.mp4")])).toBe(false);
		expect(items()).toHaveLength(99);
		expect(upload.add([file("x.mp4")])).not.toBe(false);
		expect(upload.add([file("y.mp4")])).toBe(false);
	});

	it("does not count clips already sent towards the limit", async () => {
		const { upload, sent } = start(names(100));
		await sent();

		expect(upload.add([file("x.mp4")])).not.toBe(false);
	});

	it("stops a removed file, asks to delete it and never confirms it", async () => {
		const signals: AbortSignal[] = [];
		const send = vi.fn((...[url, , , signal]: Parameters<UploadSteps<File>["send"]>) => {
			signals.push(signal);
			return url === "url of a.mp4" ? new Promise<boolean>(() => {}) : Promise.resolve(true);
		});
		const { upload, sent, steps, id, items } = start(
			[file("a.mp4"), file("b.mp4"), file("c.mp4")],
			fakeSteps({ send }),
		);
		await settle();

		const first = id(0);
		upload.remove(first);
		upload.remove(first);
		await sent();

		expect(signals[0]?.aborted).toBe(true);
		expect(items().map(({ name }) => name)).toEqual(["b.mp4", "c.mp4"]);
		expect(steps.remove.mock.calls).toEqual([["id of a.mp4"]]);

		await upload.add([file("d.mp4")]);
		upload.remove(id(2));
		await upload.publish();
		expect(steps.remove).toHaveBeenLastCalledWith("id of d.mp4");
		expect(steps.confirm.mock.calls.map(([clip]) => clip)).not.toContain("id of d.mp4");
	});

	it("never starts a waiting file that was removed", async () => {
		const sending = gate<boolean>();
		const { upload, steps, id, items } = start(names(4), fakeSteps({ send: vi.fn(sending.step) }));
		await settle();

		upload.remove(id(3));
		for (let i = 0; i < 3; i++) sending.release(true);
		await settle();

		expect(items()).toHaveLength(3);
		expect(steps.hash).toHaveBeenCalledTimes(3);
		expect(steps.remove).not.toHaveBeenCalled();
	});

	it("only takes a file that is already in the pool off the list", async () => {
		const prepare = vi.fn(async () =>
			ok<PreparedUpload>({ duplicate: true, pictureUrl: "old picture url" }),
		);
		const { upload, done, steps, id, items } = start([file("a.mp4")], fakeSteps({ prepare }));
		await done;

		upload.remove(id(0));

		expect(items()).toEqual([]);
		expect(steps.remove).not.toHaveBeenCalled();
	});

	it("forgets what needs no more attention, and keeps what failed", async () => {
		const send = vi.fn(async (url: string) => url !== "url of b.mp4");
		const { upload, sent, steps, states } = start(
			[file("a.mp4"), file("b.mp4"), file("c.mov")],
			fakeSteps({ send }),
		);
		await sent();

		upload.tidy();

		expect(states()).toEqual(["failed"]);
		expect(steps.remove).not.toHaveBeenCalled();
	});

	it("changes nothing while files are published", async () => {
		const confirming = gate<ApiResult<unknown>>();
		const { upload, sent, steps, id, items } = start(
			[file("a.mp4")],
			fakeSteps({ confirm: vi.fn(confirming.step) }),
		);
		await settle();
		void sent();
		await settle();

		expect(upload.add([file("b.mp4")])).not.toBe(false);
		upload.remove(id(0));
		void upload.retry(id(0));
		void upload.clear();
		await settle();

		expect(items().map(({ name, state }) => [name, state])).toEqual([["a.mp4", "publishing"]]);
		expect(steps.remove).not.toHaveBeenCalled();
	});

	it("clears by deleting three at a time, and ignores a refusal of a deletion", async () => {
		const deleting = gate<ApiResult<unknown>>();
		const { upload, done, steps, items } = start(
			names(7),
			fakeSteps({ remove: vi.fn(deleting.step) }),
		);
		await done;

		let cleared = false;
		void upload.clear().then(() => (cleared = true));
		expect(items()).toEqual([]);
		await settle();
		expect(deleting.waiting).toHaveLength(3);
		while (deleting.waiting.length > 0) {
			expect(cleared).toBe(false);
			deleting.release(fail(401, "unauthorized"));
			await settle();
		}

		expect(cleared).toBe(true);
		expect(deleting.most()).toBe(3);
		expect(steps.remove).toHaveBeenCalledTimes(7);
		expect(steps.refused).not.toHaveBeenCalled();
	});
});

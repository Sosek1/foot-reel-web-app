import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiResult } from "./api.ts";
import { createReelUpload, type ReelUpload, type ReelUploadSteps } from "./reel-upload.ts";

type File = { name: string; size: number };

const file = (name = "rolka.mp4"): File => ({ name, size: 10 });
const ok = <T>(data: T): ApiResult<T> => ({ ok: true, data });
const fail = <T>(status: number, error: string): ApiResult<T> => ({ ok: false, status, error });

function fakeSteps(replaced: Partial<ReelUploadSteps<File>> = {}) {
	let ids = 0;
	return {
		prepare: vi.fn<ReelUploadSteps<File>["prepare"]>(async () => {
			const id = `reel-${++ids}`;
			return ok({ id, url: `url ${id}`, pictureUrl: `picture ${id}` });
		}),
		send: vi.fn<ReelUploadSteps<File>["send"]>(async () => true),
		picture: vi.fn<ReelUploadSteps<File>["picture"]>(async () => true),
		confirm: vi.fn<ReelUploadSteps<File>["confirm"]>(async () => ok({})),
		remove: vi.fn<ReelUploadSteps<File>["remove"]>(async () => ok(null)),
		refused: vi.fn(),
		...replaced,
	};
}

function make(replaced: Partial<ReelUploadSteps<File>> = {}) {
	const steps = fakeSteps(replaced);
	const seen: (ReelUpload | null)[] = [];
	const upload = createReelUpload<File>(steps, (current) => seen.push(current));
	const state = () => upload.current()?.state ?? null;
	return { steps, upload, state, seen };
}

/** A send that the test finishes. */
function held() {
	let finish: (sent: boolean) => void = () => {};
	const send: ReelUploadSteps<File>["send"] = (_url, _file, onProgress) => {
		onProgress(40);
		return new Promise((resolve) => {
			finish = resolve;
		});
	};
	return { send, finish: (sent: boolean) => finish(sent) };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const run = async (promise: Promise<unknown>) => {
	await vi.advanceTimersByTimeAsync(10_000);
	await promise;
};

describe("the upload of a reel", () => {
	it("confirms only after the file arrived", async () => {
		const { send, finish } = held();
		const { upload, steps, state } = make({ send });

		const done = upload.start("order-1", file());
		await vi.advanceTimersByTimeAsync(0);
		expect(upload.current()).toMatchObject({ orderId: "order-1", state: "sending", percent: 40 });
		expect(steps.confirm).not.toHaveBeenCalled();
		finish(true);
		await run(done);

		expect(state()).toBe("sent");
		expect(steps.prepare).toHaveBeenCalledWith("order-1", { name: "rolka.mp4", size: 10 });
		expect(steps.confirm).toHaveBeenCalledWith("order-1", "reel-1", { name: "rolka.mp4" });
	});

	it("goes on without a picture", async () => {
		const { upload, state } = make({ picture: async () => false });
		await run(upload.start("order-1", file()));
		expect(state()).toBe("sent");
	});

	it("does not start a second one while one is unfinished", async () => {
		const { send, finish } = held();
		const { upload, steps } = make({ send });
		const done = upload.start("order-1", file());
		await vi.advanceTimersByTimeAsync(0);

		await upload.start("order-2", file());

		expect(upload.current()!.orderId).toBe("order-1");
		expect(steps.prepare).toHaveBeenCalledTimes(1);
		finish(true);
		await run(done);
	});

	it("repeats an unclear confirmation, then waits, and only confirms on retry", async () => {
		const confirm = vi.fn<ReelUploadSteps<File>["confirm"]>(async () => fail(503, "x"));
		const { upload, steps, state } = make({ confirm });

		await run(upload.start("order-1", file()));
		expect(state()).toBe("unclear");
		expect(confirm).toHaveBeenCalledTimes(4);

		confirm.mockResolvedValue(ok({}));
		await run(upload.retry());

		expect(state()).toBe("sent");
		expect(steps.prepare).toHaveBeenCalledTimes(1);
		expect(steps.send).toHaveBeenCalledTimes(1);
	});

	it("starts anew under a new ID after a failure, taking the old file back", async () => {
		const send = vi.fn<ReelUploadSteps<File>["send"]>(async () => false);
		const { upload, steps, state } = make({ send });
		await run(upload.start("order-1", file()));
		expect(state()).toBe("failed");

		send.mockResolvedValue(true);
		await run(upload.retry());

		expect(state()).toBe("sent");
		expect(steps.remove).toHaveBeenCalledWith("order-1", "reel-1");
		expect(steps.confirm).toHaveBeenCalledWith("order-1", "reel-2", { name: "rolka.mp4" });
	});

	it("takes back what a failed upload left when another order's starts", async () => {
		const send = vi.fn<ReelUploadSteps<File>["send"]>(async () => false);
		const { upload, steps } = make({ send });
		await run(upload.start("order-1", file()));

		send.mockResolvedValue(true);
		await run(upload.start("order-2", file()));

		expect(steps.remove).toHaveBeenCalledWith("order-1", "reel-1");
		expect(upload.current()).toMatchObject({ orderId: "order-2", state: "sent" });
	});

	it("fails on a refused file", async () => {
		const { upload, state } = make({ confirm: async () => fail(422, "file_rejected") });
		await run(upload.start("order-1", file()));
		expect(state()).toBe("failed");
	});

	it("cancels while sending and takes the file back", async () => {
		const { send, finish } = held();
		const { upload, steps, state } = make({ send });
		const done = upload.start("order-1", file());
		await vi.advanceTimersByTimeAsync(0);

		expect(await upload.cancel()).toBe(true);

		expect(state()).toBeNull();
		expect(steps.remove).toHaveBeenCalledWith("order-1", "reel-1");
		finish(true);
		await run(done);
		expect(steps.confirm).not.toHaveBeenCalled();
	});

	it("does not cancel while publishing, and says so", async () => {
		const { upload, steps, state } = make({ confirm: () => new Promise(() => {}) });
		void upload.start("order-1", file());
		await vi.advanceTimersByTimeAsync(0);
		expect(state()).toBe("publishing");

		expect(await upload.cancel()).toBe(false);

		expect(state()).toBe("publishing");
		expect(steps.remove).not.toHaveBeenCalled();
	});

	it.each([
		["sent", fail(409, "in_use"), false],
		[null, ok(null), true],
		["unclear", fail(503, "x"), false],
	] as const)("leaves %s after cancelling an unclear one", async (after, answer, stopped) => {
		const { upload, state } = make({
			confirm: async () => fail(0, "network"),
			remove: async () => answer,
		});
		await run(upload.start("order-1", file()));

		expect(await upload.cancel()).toBe(stopped);
		expect(state()).toBe(after);
	});

	it.each([401, 403])("stops on %s and says so once", async (status) => {
		const { upload, steps } = make({ prepare: async () => fail(status, "x") });
		await run(upload.start("order-1", file()));
		expect(steps.refused).toHaveBeenCalledTimes(1);
		expect(steps.send).not.toHaveBeenCalled();
	});

	it.each([401, 403])("leaves the panel when taking the file back answers %s", async (status) => {
		const { upload, steps } = make({
			send: async () => false,
			remove: async () => fail(status, "x"),
		});
		await run(upload.start("order-1", file()));
		await upload.cancel();
		expect(steps.refused).toHaveBeenCalledTimes(1);
	});

	it("forgets only one that was sent", async () => {
		const { upload, state } = make();
		await run(upload.start("order-1", file()));
		upload.forget();
		expect(state()).toBeNull();
	});
});

import { AwsClient } from "aws4fetch";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeAuth, FAKE_SECRET_KEY, type FakeAuth } from "../../test/fake-auth.ts";
import { createFakeR2, type FakeR2 } from "../../test/fake-r2.ts";
import { createFakeTables, type FakeTables } from "../../test/fake-tables.ts";
import app from "./index.ts";

const LIMIT = 104_857_600;
/** Long enough for the Worker's own 10-second limit to act. */
const SLOW = { timeout: 11_000 };

let auth: FakeAuth;
let r2: FakeR2;
let tables: FakeTables;
let env: Env;
let footballer: string;
let other: string;
let admin: string;
let cookies: { admin: string; footballer: string };
let logged: string[];

function send(request: Request) {
	const { host, pathname } = new URL(request.url);
	if (host === "r2.test") return r2.fetch(request);
	return (pathname.startsWith("/rest/") ? tables : auth).fetch(request);
}

async function logIn(email: string) {
	const response = await app.request(
		"/api/login",
		{
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ email, password: "password" }),
		},
		env,
	);
	return response.headers
		.getSetCookie()
		.map((line) => line.split(";")[0])
		.join("; ");
}

beforeEach(async () => {
	auth = createFakeAuth();
	const add = (email: string, role: string) =>
		auth.addUser({ email, password: "password", app_metadata: { role, name: email } }).id;
	footballer = add("franek@example.com", "footballer");
	other = add("olek@example.com", "footballer");
	admin = add("admin@example.com", "admin");
	r2 = createFakeR2();
	tables = createFakeTables((id) => auth.users.has(id));
	env = {
		SUPABASE_URL: "http://fake.test",
		SUPABASE_SECRET_KEY: FAKE_SECRET_KEY,
		R2_ACCESS_KEY_ID: "local-key",
		R2_SECRET_ACCESS_KEY: "local-secret",
		R2_S3_URL: "http://r2.test/foot-reel-clips",
		CLIPS: r2.binding,
		COMMIT_SHA: "test",
	} as unknown as Env;
	vi.stubGlobal("fetch", (input: RequestInfo, init?: RequestInit) => send(new Request(input, init)));
	logged = [];
	for (const method of ["log", "warn", "error"] as const) {
		vi.spyOn(console, method).mockImplementation((...parts: unknown[]) => {
			logged.push(parts.map(String).join(" "));
		});
	}
	cookies = {
		admin: await logIn("admin@example.com"),
		footballer: await logIn("franek@example.com"),
	};
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

function call(method: string, path: string, body?: unknown, cookie = cookies.admin) {
	return app.request(
		`/api/admin/footballers/${path}`,
		{
			method,
			headers: { "content-type": "application/json", cookie },
			body: body === undefined ? undefined : JSON.stringify(body),
		},
		env,
	);
}

const hash = (letter: string) => letter.repeat(64);
const keyOf = (owner: string, id: string) => `footballers/${owner}/${id}.mp4`;
const pictureOf = (owner: string, id: string) => `footballers/${owner}/${id}.jpg`;

type Prepared = { id: string; url: string; pictureUrl: string };

/** Sends bytes to a signed link, as the browser does. */
async function put(url: string, type: string, size = 3) {
	const response = await send(
		new Request(url, { method: "PUT", headers: { "content-type": type }, body: new Uint8Array(size) }),
	);
	expect(response.status).toBe(200);
}

type File = { name?: string; size?: number; sha256?: string; batchId?: string; owner?: string };

const BATCH = "11111111-1111-4111-8111-111111111111";

function withDefaults(file: File) {
	return {
		name: "01_06m10s-07m10s.mp4",
		size: 5,
		sha256: hash("a"),
		batchId: BATCH,
		owner: footballer,
		...file,
	};
}

const prepare = (file: File = {}) => {
	const { name, size, sha256, owner } = withDefaults(file);
	return call("POST", `${owner}/clips/uploads`, { name, size, sha256 });
};

const confirm = (id: string, file: File = {}) => {
	const { name, sha256, batchId, owner } = withDefaults(file);
	return call("PUT", `${owner}/clips/${id}`, { name, sha256, batchId });
};

/** Prepares and sends a file as the browser does, without confirming it. */
async function sent(file: File = {}) {
	const { size, owner } = withDefaults(file);
	const response = await prepare(file);
	expect(response.status).toBe(201);
	const { id, url, pictureUrl } = (await response.json()) as Prepared;
	await put(url, "video/mp4", Math.min(size, 10));
	await put(pictureUrl, "image/jpeg");
	// The fake keeps only a size, so no test has to move 100 MB.
	r2.objects.set(keyOf(owner, id), size);
	return id;
}

async function uploaded(file: File = {}) {
	const id = await sent(file);
	expect((await confirm(id, file)).status).toBe(200);
	return id;
}

type Clip = { id: string; name: string; size: number; createdAt: string };

async function list(owner = footballer) {
	const response = await call("GET", `${owner}/clips`);
	expect(response.status).toBe(200);
	return ((await response.json()) as { clips: Clip[] }).clips;
}

async function expectError(response: Response, status: number, error: string) {
	expect(response.status).toBe(status);
	expect(await response.json()).toEqual({ error });
}

describe("access to clips", () => {
	const id = "22222222-2222-4222-8222-222222222222";
	const routes = [
		["GET", ""],
		["POST", "/uploads"],
		["PUT", `/${id}`],
		["GET", `/${id}/link`],
		["DELETE", `/${id}`],
		["DELETE", `/uploads/${id}`],
	] as const;

	it.each(routes)("is closed to strangers and footballers: %s %s", async (method, path) => {
		const url = `${footballer}/clips${path}`;
		const body = method === "GET" ? undefined : {};

		await expectError(await call(method, url, body, ""), 401, "unauthenticated");
		await expectError(await call(method, url, body, cookies.footballer), 403, "no_access");
		expect(tables.requests).toEqual([]);
		expect(r2.calls).toEqual([]);
	});

	it.each(routes)("answers 404 to a malformed ID: %s %s", async (method, path) => {
		const body = method === "GET" ? undefined : {};
		await expectError(await call(method, `someone/clips${path}`, body), 404, "not_found");
		if (path.includes(id)) {
			const bad = `${footballer}/clips${path.replace(id, "clip")}`;
			await expectError(await call(method, bad, body), 404, "not_found");
		}
		expect(tables.requests).toEqual([]);
		expect(r2.calls).toEqual([]);
	});
});

describe("preparing an upload", () => {
	it("answers with an ID and an hour-long link tied to the key and the type", async () => {
		const response = await prepare();

		expect(response.status).toBe(201);
		const body = (await response.json()) as { id: string; url: string };
		const url = new URL(body.url);
		expect(url.pathname).toBe(`/foot-reel-clips/${keyOf(footballer, body.id)}`);
		expect(url.searchParams.get("X-Amz-Expires")).toBe("3600");
		expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-type;host");
		expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
	});

	it("gives a second link that takes one JPEG at the clip's own picture key", async () => {
		const response = await prepare();

		const body = (await response.json()) as Prepared;
		const url = new URL(body.pictureUrl);
		expect(url.pathname).toBe(`/foot-reel-clips/${pictureOf(footballer, body.id)}`);
		expect(url.searchParams.get("X-Amz-Expires")).toBe("3600");
		expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-type;host");
		// The same address signed again: only as a JPEG does it give the same signature.
		const signedAs = async (type: string) => {
			const again = new URL(url.origin + url.pathname);
			again.searchParams.set("X-Amz-Expires", "3600");
			const { url: signed } = await new AwsClient({
				accessKeyId: "local-key",
				secretAccessKey: "local-secret",
				service: "s3",
				region: "auto",
			}).sign(again.toString(), {
				method: "PUT",
				headers: { "content-type": type },
				aws: {
					signQuery: true,
					allHeaders: true,
					datetime: url.searchParams.get("X-Amz-Date")!,
				},
			});
			return new URL(signed).searchParams.get("X-Amz-Signature");
		};
		const signature = url.searchParams.get("X-Amz-Signature");
		expect(await signedAs("image/jpeg")).toBe(signature);
		expect(await signedAs("video/mp4")).not.toBe(signature);
	});

	it("writes no row, so the clip is not listed", async () => {
		await sent();

		expect(tables.rows).toEqual([]);
		expect(await list()).toEqual([]);
	});

	it.each([
		["a name that is not .mp4", { name: "clip.mov" }],
		["no name", { name: "" }],
		["a name of 256 characters", { name: `${"a".repeat(252)}.mp4` }],
		["an empty file", { size: 0 }],
		["one byte above the limit", { size: LIMIT + 1 }],
		["a size that is not whole", { size: 1.5 }],
		["a size as text", { size: "5" as unknown as number }],
		["an upper-case hash", { sha256: hash("A") }],
		["a short hash", { sha256: "abc" }],
	])("refuses %s", async (_, file) => {
		await expectError(await prepare(file), 400, "invalid_input");
		expect(tables.requests).toEqual([]);
	});

	it("refuses a body that is not JSON", async () => {
		await expectError(await call("POST", `${footballer}/clips/uploads`), 400, "invalid_input");
	});

	it("takes a file of exactly the limit and a name in any letter case", async () => {
		const response = await prepare({ size: LIMIT, name: `${"a".repeat(251)}.MP4` });
		expect(response.status).toBe(201);
	});

	it("gives no link for an administrator's or an unknown ID", async () => {
		await expectError(await prepare({ owner: admin }), 404, "not_found");
		await expectError(await prepare({ owner: crypto.randomUUID() }), 404, "not_found");
	});
});

describe("confirming an upload", () => {
	it("adds the clip to the list, with the size taken from the bucket", async () => {
		const id = await sent({ size: 7 });
		expect(await list()).toEqual([]);

		const response = await confirm(id);

		const clip = {
			id,
			name: "01_06m10s-07m10s.mp4",
			size: 7,
			createdAt: expect.any(String),
			removedAt: null,
		};
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ clip });
		expect(await list()).toEqual([
			{ ...clip, picture: expect.any(String), marked: false, inReel: false, watched: false, note: "" },
		]);
	});

	it("answers the same when repeated, keeping one row and the file", async () => {
		const id = await uploaded();
		// A confirmed clip is answered from its row: its file is not judged again.
		r2.faults.set("head", "error");

		const again = await confirm(id);

		expect(again.status).toBe(200);
		expect(tables.rows).toHaveLength(1);
		expect(r2.objects.has(keyOf(footballer, id))).toBe(true);
	});

	it("keeps the file when a second confirmation overtakes the first", async () => {
		const id = await sent();

		const answers = await Promise.all([confirm(id), confirm(id)]);

		expect(answers.map(({ status }) => status)).toEqual([200, 200]);
		expect(tables.rows).toHaveLength(1);
		expect(r2.objects.has(keyOf(footballer, id))).toBe(true);
	});

	it("says when nothing was uploaded", async () => {
		const { id } = (await (await prepare()).json()) as { id: string };
		await expectError(await confirm(id), 409, "not_uploaded");
		expect(tables.rows).toEqual([]);
	});

	it.each([0, LIMIT + 1])("rejects and deletes a file of %i bytes", async (size) => {
		const id = await sent();
		r2.objects.set(keyOf(footballer, id), size);

		await expectError(await confirm(id), 422, "file_rejected");

		expect(r2.objects.size).toBe(0);
		expect(tables.rows).toEqual([]);
	});

	it("takes a file of exactly the limit", async () => {
		await uploaded({ size: LIMIT });
		expect((await list())[0]?.size).toBe(LIMIT);
	});

	it.each([
		["name", { name: "clip.mov" }],
		["hash", { sha256: "abc" }],
		["batch ID", { batchId: "first" }],
	])("refuses a bad %s", async (_, file) => {
		const id = await sent();
		await expectError(await confirm(id, file), 400, "invalid_input");
		expect(tables.rows).toEqual([]);
	});
});

describe("the same file", () => {
	it("is not sent again, but gets a link for the picture of the clip already in the pool", async () => {
		const id = await uploaded();

		const response = await prepare({ name: "other.mp4" });

		expect(response.status).toBe(200);
		const body = (await response.json()) as { duplicate: boolean; pictureUrl: string };
		expect(Object.keys(body).sort()).toEqual(["duplicate", "pictureUrl"]);
		expect(body.duplicate).toBe(true);
		expect(new URL(body.pictureUrl).pathname).toBe(`/foot-reel-clips/${pictureOf(footballer, id)}`);
	});

	it("is refused when confirming, and the second object is deleted", async () => {
		const first = await sent();
		const second = await sent({ name: "other.mp4" });
		expect((await confirm(first)).status).toBe(200);

		await expectError(await confirm(second, { name: "other.mp4" }), 409, "duplicate");

		expect([...r2.objects.keys()].sort()).toEqual(
			[keyOf(footballer, first), pictureOf(footballer, first)].sort(),
		);
		expect(tables.rows).toHaveLength(1);
	});

	it("can be uploaded to another footballer", async () => {
		await uploaded();
		await uploaded({ owner: other });
		expect(await list(other)).toHaveLength(1);
		expect(await list()).toHaveLength(1);
	});

	it("is not two different files that share a name", async () => {
		await uploaded();
		await uploaded({ sha256: hash("b") });
		expect(await list()).toHaveLength(2);
	});
});

describe("the order of the list", () => {
	it("puts the newest batch first and sorts by name within a batch", async () => {
		const older = "33333333-3333-4333-8333-333333333333";
		const row = (name: string, batch_id: string, created_at: string) => ({
			id: crypto.randomUUID(),
			footballer_id: footballer,
			original_name: name,
			size_bytes: 1,
			sha256: crypto.randomUUID(),
			batch_id,
			created_at,
		});
		tables.rows.push(
			row("10.mp4", BATCH, "2026-02-01T10:00:00.000001+00:00"),
			row("ą.mp4", older, "2026-01-01T10:00:00+00:00"),
			row("2.mp4", BATCH, "2026-02-01T10:00:05+00:00"),
			row("b.mp4", older, "2026-01-01T10:00:01+00:00"),
			// Confirmed last, after "Ponów nieudane": it stays with its batch.
			row("a.mp4", older, "2026-03-01T10:00:00+00:00"),
		);

		const names = (await list()).map(({ name }) => name);

		expect(names).toEqual(["2.mp4", "10.mp4", "a.mp4", "ą.mp4", "b.mp4"]);
	});

	it("lists more than the 1000 rows the server gives at once", async () => {
		for (let i = 0; i < 1001; i++) {
			tables.rows.push({
				id: crypto.randomUUID(),
				footballer_id: footballer,
				original_name: `${i}.mp4`,
				size_bytes: 1,
				sha256: String(i),
				batch_id: BATCH,
				created_at: "2026-01-01T00:00:00Z",
			});
		}

		const clips = await list();

		expect(clips).toHaveLength(1001);
		expect(clips.at(-1)?.name).toBe("1000.mp4");
	});
});

describe("watching and deleting", () => {
	it("gives an hour-long link to watch a clip", async () => {
		const id = await uploaded();

		const response = await call("GET", `${footballer}/clips/${id}/link`);

		expect(response.status).toBe(200);
		const url = new URL(((await response.json()) as { url: string }).url);
		expect(url.pathname).toBe(`/foot-reel-clips/${keyOf(footballer, id)}`);
		expect(url.searchParams.get("X-Amz-Expires")).toBe("3600");
	});

	it("keeps the row when the picture cannot be deleted, and succeeds the next time", async () => {
		const id = await uploaded();
		r2.faults.set(`delete ${pictureOf(footballer, id)}`, "error");

		await expectError(
			await call("DELETE", `${footballer}/clips/${id}`),
			503,
			"storage_unavailable",
		);
		expect(tables.rows).toHaveLength(1);

		r2.faults.clear();
		expect((await call("DELETE", `${footballer}/clips/${id}`)).status).toBe(204);
		expect(r2.objects.size).toBe(0);
		expect(tables.rows).toEqual([]);
	});

	it("deletes the file, the picture and the row, and answers 204 again afterwards", async () => {
		const id = await uploaded();
		expect(r2.objects.has(pictureOf(footballer, id))).toBe(true);

		expect((await call("DELETE", `${footballer}/clips/${id}`)).status).toBe(204);
		expect(r2.objects.size).toBe(0);
		expect(tables.rows).toEqual([]);
		expect((await call("DELETE", `${footballer}/clips/${id}`)).status).toBe(204);
		// The same content can then be uploaded again.
		await uploaded();
	});

	it("finds the object when the IDs are written in capitals", async () => {
		const id = await uploaded();

		const path = `${footballer.toUpperCase()}/clips/${id.toUpperCase()}`;
		expect((await call("DELETE", path)).status).toBe(204);

		expect(r2.objects.size).toBe(0);
		expect(tables.rows).toEqual([]);
	});

	it("finds nothing under another footballer's ID and changes nothing", async () => {
		const id = await uploaded();

		await expectError(await call("GET", `${other}/clips/${id}/link`), 404, "not_found");
		expect((await call("DELETE", `${other}/clips/${id}`)).status).toBe(204);

		expect(tables.rows).toHaveLength(1);
		expect(r2.objects.has(keyOf(footballer, id))).toBe(true);
	});

	it("keeps the clip listed when the row cannot be deleted, and succeeds the next time", async () => {
		const id = await uploaded();
		tables.faults.set("delete", 500);

		await expectError(
			await call("DELETE", `${footballer}/clips/${id}`),
			503,
			"storage_unavailable",
		);
		expect(r2.objects.size).toBe(0);
		expect(await list()).toHaveLength(1);

		tables.faults.clear();
		expect((await call("DELETE", `${footballer}/clips/${id}`)).status).toBe(204);
		expect(await list()).toEqual([]);
	});

	it("keeps the row when the file cannot be deleted", async () => {
		const id = await uploaded();
		r2.faults.set("delete", "error");

		await expectError(
			await call("DELETE", `${footballer}/clips/${id}`),
			503,
			"storage_unavailable",
		);
		expect(tables.rows).toHaveLength(1);
	});
});

describe("removing a file that was never confirmed", () => {
	it("deletes the file and the picture, and answers 204", async () => {
		const id = await sent();

		const response = await call("DELETE", `${footballer}/clips/${id}`);

		expect(response.status).toBe(204);
		expect([...r2.objects.keys()]).toEqual([]);
	});

	it("deletes nothing when the orders cannot be read", async () => {
		const id = await sent();
		tables.faults.set("select orders", 500);

		const response = await call("DELETE", `${footballer}/clips/${id}`);

		expect(response.status).toBe(503);
		expect(r2.objects.size).toBe(2);
	});
});

describe("taking back a file that was not sent", () => {
	const discard = (id: string) => call("DELETE", `${footballer}/clips/uploads/${id}`);

	it("deletes the file and the picture, and answers 204 again afterwards", async () => {
		const id = await sent();

		expect((await discard(id)).status).toBe(204);
		expect(r2.objects.size).toBe(0);
		expect((await discard(id)).status).toBe(204);
	});

	it("leaves a clip that is in the pool after all, with its file and picture", async () => {
		const id = await uploaded();

		await expectError(await discard(id), 409, "in_pool");

		expect(r2.objects.size).toBe(2);
		expect((await list()).map((clip) => clip.id)).toEqual([id]);
	});

	it.each(["select", "select orders"] as const)("deletes nothing when %s fails", async (fault) => {
		const id = await sent();
		tables.faults.set(fault, 500);

		expect((await discard(id)).status).toBe(503);
		expect(r2.objects.size).toBe(2);
	});

	it("leaves no row without a file when a confirmation overtakes it", async () => {
		const id = await sent();
		const remove = r2.binding.delete;
		let late: Response | undefined;
		r2.binding.delete = async (key) => {
			late ??= await confirm(id);
			return remove(key);
		};

		const response = await discard(id);
		r2.binding.delete = remove;

		expect(late?.status).toBe(200);
		expect(response.status).toBe(204);
		expect(r2.objects.size).toBe(0);
		expect(await list()).toEqual([]);
	});
});

describe("the administrator's pictures", () => {
	it("gives each clip its own signed picture", async () => {
		const first = await uploaded();
		const second = await uploaded({ name: "02.mp4", sha256: hash("b") });
		r2.objects.delete(pictureOf(footballer, second));

		const response = await call("GET", `${footballer}/clips`);

		const { clips } = (await response.json()) as { clips: { id: string; picture: string }[] };
		expect(clips.map(({ id }) => id).sort()).toEqual([first, second].sort());
		for (const { id, picture } of clips) {
			const url = new URL(picture);
			expect(url.pathname).toBe(`/foot-reel-clips/${pictureOf(footballer, id)}`);
			expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
		}
	});

	it("fails the whole list when a picture cannot be signed", async () => {
		await uploaded();
		env.R2_S3_URL = "not an address";

		const response = await call("GET", `${footballer}/clips`);

		expect(response.status).toBe(503);
		expect(await response.json()).toEqual({ error: "storage_unavailable" });
	});
});

describe("the administrator's states", () => {
	type State = { id: string; marked: boolean; inReel: boolean; watched: boolean; note: string };
	const UNTOUCHED = { marked: false, inReel: false, watched: false, note: "" };
	const AT = "2026-02-01T00:00:00+00:00";

	async function states(owner = footballer) {
		const clips = (await list(owner)) as unknown as State[];
		return Object.fromEntries(
			clips.map(({ id, marked, inReel, watched, note }) => [
				id,
				{ marked, inReel, watched, note },
			]),
		);
	}

	const mark = (clip_id: string, footballer_id = footballer) =>
		tables.marks.push({ footballer_id, clip_id, created_at: AT });
	const view = (clip_id: string, footballer_id = footballer) =>
		tables.views.push({ footballer_id, clip_id, created_at: AT });
	const write = (clip_id: string, note: string, footballer_id = footballer) =>
		tables.notes.push({ footballer_id, clip_id, note, updated_at: AT });
	const order = (clip_ids: string[], footballer_id = footballer) =>
		tables.orders.push({
			id: crypto.randomUUID(),
			footballer_id,
			clip_ids,
			notes: "",
			created_at: AT,
		});

	const two = async () => [await uploaded(), await uploaded({ name: "02.mp4", sha256: hash("b") })];

	it("says for each clip whether it is saved, in a reel and watched, and gives its note", async () => {
		const [touched, untouched] = (await two()) as [string, string];
		mark(touched);
		view(touched);
		write(touched, "lewa noga\nostatnia akcja");
		order([touched]);

		expect(await states()).toEqual({
			[touched]: { marked: true, inReel: true, watched: true, note: "lewa noga\nostatnia akcja" },
			[untouched]: UNTOUCHED,
		});
	});

	it.each([
		["saved", (id: string) => mark(id), { marked: true }],
		["watched", (id: string) => view(id), { watched: true }],
		["noted", (id: string) => write(id, "raz"), { note: "raz" }],
		["ordered", (id: string) => order([id]), { inReel: true }],
	])("sets nothing else on a clip that is only %s", async (_, touch, expected) => {
		const id = await uploaded();
		touch(id);

		expect(await states()).toEqual({ [id]: { ...UNTOUCHED, ...expected } });
	});

	it("counts a clip that is in two orders", async () => {
		const [a, b] = (await two()) as [string, string];
		order([a, b]);
		order([a]);

		const all = await states();

		expect(all[a]?.inReel).toBe(true);
		expect(all[b]?.inReel).toBe(true);
	});

	it("shows nothing of another footballer's save, view, note and order", async () => {
		const id = await uploaded();
		mark(id, other);
		view(id, other);
		write(id, "nie moje", other);
		order([id], other);

		expect(await states()).toEqual({ [id]: UNTOUCHED });
	});

	it("keeps the states of a removed clip", async () => {
		const id = await uploaded();
		mark(id);
		view(id);
		write(id, "raz");
		order([id]);
		tables.rows[0]!.removed_at = AT;

		const [clip] = await list();

		expect(clip).toMatchObject({ removedAt: AT, marked: true, inReel: true, watched: true, note: "raz" });
	});

	it("answers for an account that is no longer a footballer's", async () => {
		const id = await uploaded();
		mark(id);
		auth.users.get(footballer)!.app_metadata.role = "admin";

		expect((await states())[id]?.marked).toBe(true);
	});

	it.each(["clips", "clip_marks", "orders", "clip_views", "clip_notes"] as const)(
		"answers 503 when %s cannot be read",
		async (table) => {
			await uploaded();
			tables.faults.set(`select ${table}`, 500);

			await expectError(await call("GET", `${footballer}/clips`), 503, "storage_unavailable");
		},
	);
});

describe("a footballer's own clips", () => {
	const watch = (cookie = cookies.footballer, query = "") =>
		app.request(`/api/clips${query}`, { headers: { cookie } }, env);

	type Watchable = { id: string; url: string; picture: string };

	async function watchable(cookie = cookies.footballer, query = "") {
		const response = await watch(cookie, query);
		expect(response.status).toBe(200);
		return ((await response.json()) as { clips: Watchable[] }).clips;
	}

	it("is closed to strangers and administrators, without asking the table", async () => {
		await expectError(await watch(""), 401, "unauthenticated");
		await expectError(await watch(cookies.admin), 403, "no_access");
		expect(tables.requests).toEqual([]);
		expect(r2.calls).toEqual([]);
	});

	it("answers [] for an empty pool and forbids storing the answer", async () => {
		const response = await watch();

		expect(response.status).toBe(200);
		expect(response.headers.get("Cache-Control")).toBe("no-store");
		expect(await response.json()).toEqual({ clips: [], removed: [] });
	});

	it("gives only the caller's clips, whatever ID the request carries", async () => {
		const mine = await uploaded();
		await uploaded({ owner: other });

		for (const query of ["", `?footballerId=${other}&id=${other}`]) {
			expect((await watchable(cookies.footballer, query)).map(({ id }) => id)).toEqual([mine]);
		}
		expect((await app.request(`/api/clips/${other}`, { headers: { cookie: cookies.footballer } }, env)).status).toBe(404);
	});

	it("keeps the order of the administrator's list and gives only an ID, two links, three flags, the reels and a note", async () => {
		await uploaded({ name: "2.mp4", sha256: hash("b") });
		await uploaded({ name: "10.mp4", sha256: hash("c") });
		await uploaded({ name: "1.mp4", sha256: hash("d") });

		const clips = await watchable();

		expect(clips.map(({ id }) => id)).toEqual((await list()).map(({ id }) => id));
		for (const clip of clips) expect(Object.keys(clip).sort()).toEqual(["id", "inReel", "marked", "note", "picture", "reels", "url", "watched"]);
	});

	it("gives hour-long signed links to read the footballer's own objects", async () => {
		const id = await uploaded();

		const [clip] = await watchable();

		const url = new URL(clip!.url);
		expect(url.pathname).toBe(`/foot-reel-clips/${keyOf(footballer, id)}`);
		expect(url.searchParams.get("X-Amz-Expires")).toBe("3600");
		expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("host");
		expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
	});

	it("gives a signed link to each picture, also when there is none in the bucket", async () => {
		const id = await uploaded();
		r2.objects.delete(pictureOf(footballer, id));

		const [clip] = await watchable();

		const url = new URL(clip!.picture);
		expect(url.pathname).toBe(`/foot-reel-clips/${pictureOf(footballer, id)}`);
		expect(url.searchParams.get("X-Amz-Expires")).toBe("3600");
		expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
		expect(logged.join("\n")).not.toContain("X-Amz");
	});

	it("answers 503 when the session cannot be checked", async () => {
		auth.faults.set("user", "network");
		auth.faults.set("jwks", "network");
		await expectError(await watch(), 503, "auth_unavailable");
		expect(tables.requests).toEqual([]);
	});

	it("answers 503 when the table fails, and logs no key or link", async () => {
		await uploaded();
		tables.faults.set("select", 500);

		await expectError(await watch(), 503, "storage_unavailable");
		expect(logged.join("\n")).not.toContain("footballers/");
	});

	it("never gives a partial list when a link cannot be signed", async () => {
		await uploaded();
		await uploaded({ sha256: hash("b") });
		env.R2_S3_URL = "not an address";

		await expectError(await watch(), 503, "storage_unavailable");

		const text = logged.join("\n");
		for (const secret of ["X-Amz", "footballers/", "local-secret"]) {
			expect(text).not.toContain(secret);
		}
	});
});

describe("faults", () => {
	it("answers 503 when the footballer cannot be checked", async () => {
		auth.faults.set("admin", 500);
		await expectError(await prepare(), 503, "auth_unavailable");
	});

	it("gives up on a table that never answers", SLOW, async () => {
		tables.faults.set("select", "hang");
		await expectError(await call("GET", `${footballer}/clips`), 503, "storage_unavailable");
	});

	it("gives up on a bucket that never answers", SLOW, async () => {
		const id = await sent();
		r2.faults.set("head", "hang");
		await expectError(await confirm(id), 503, "storage_unavailable");
	});

	it("never logs a key, a link or a file name", async () => {
		const name = "tajny-mecz.mp4";
		const id = await sent({ name });
		r2.faults.set("head", "error");
		await confirm(id, { name });
		r2.faults.clear();
		for (const operation of ["select", "insert", "delete"] as const) {
			tables.faults.set(operation, operation === "insert" ? "network" : "denied");
			await confirm(id, { name });
			await call("DELETE", `${footballer}/clips/${id}`);
			tables.faults.clear();
		}
		env.R2_S3_URL = "not an address";
		await prepare({ name, sha256: hash("c") });

		expect(logged.length).toBeGreaterThan(0);
		const text = logged.join("\n");
		for (const secret of [name, id, "X-Amz", "footballers/", "local-secret", FAKE_SECRET_KEY]) {
			expect(text).not.toContain(secret);
		}
	});
});

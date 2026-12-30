import { describe, expect, it } from "vitest";
import type { ApiResult } from "./api.ts";
import { createClipNotes } from "./clip-notes.ts";

const ok: ApiResult<null> = { ok: true, data: null };
const fail = (status: number): ApiResult<null> => ({ ok: false, status, error: "no" });

function setup() {
	const sent: [string, string][] = [];
	const refused: number[] = [];
	let answer: ApiResult<unknown> = ok;
	let time = 0;
	const ticket = () => ++time;
	const notes = createClipNotes({
		ticket,
		send: async (clipId, note) => {
			sent.push([clipId, note]);
			return answer;
		},
		onRefused: (status) => refused.push(status),
	});
	const shown = () => Object.fromEntries(notes.snapshot());
	const answers = (result: ApiResult<unknown>) => (answer = result);
	return { notes, ticket, sent, refused, shown, answers };
}

const listed = (note: string, id = "a") => [{ id, note }];

describe("the notes of one account", () => {
	it("takes the server's notes, without empty ones, as one object until they change", () => {
		const { notes, ticket, shown } = setup();
		let heard = 0;
		notes.subscribe(() => heard++);

		notes.list([...listed("pierwsza"), ...listed("", "b")], ticket());

		expect(shown()).toEqual({ a: "pierwsza" });
		expect(notes.snapshot()).toBe(notes.snapshot());
		expect(heard).toBe(1);
	});

	it("sends the trimmed text and shows it once the server confirms", async () => {
		const { notes, sent, shown } = setup();

		const outcome = notes.save("a", "  zwolnij \n");

		expect(shown()).toEqual({});
		expect(await outcome).toBe("saved");
		expect(sent).toEqual([["a", "zwolnij"]]);
		expect(shown()).toEqual({ a: "zwolnij" });
	});

	it("removes a note with an empty text", async () => {
		const { notes, ticket, sent, shown } = setup();
		notes.list(listed("stara"), ticket());

		expect(await notes.save("a", "   ")).toBe("saved");

		expect(sent).toEqual([["a", ""]]);
		expect(shown()).toEqual({});
	});

	it("is not brought back to an old note by a list asked for before the save", async () => {
		const { notes, ticket, shown } = setup();
		notes.list([...listed("stara"), ...listed("usuwana", "b")], ticket());
		const early = ticket();

		await notes.save("a", "nowa");
		await notes.save("b", "");
		notes.list([...listed("stara"), ...listed("usuwana", "b")], early);

		expect(shown()).toEqual({ a: "nowa" });
	});

	it("takes a list asked for after the save", async () => {
		const { notes, ticket, shown } = setup();
		await notes.save("a", "nowa");

		notes.list(listed("z innego telefonu"), ticket());

		expect(shown()).toEqual({ a: "z innego telefonu" });
	});

	it("ignores a list older than the newest one taken", () => {
		const { notes, ticket, shown } = setup();
		const early = ticket();
		notes.list(listed("nowsza"), ticket());

		notes.list(listed("starsza"), early);

		expect(shown()).toEqual({ a: "nowsza" });
	});

	it.each([
		[0, "offline"],
		[500, "failed"],
		[503, "failed"],
		[400, "failed"],
		[404, "gone"],
	] as const)("changes nothing on status %i, and answers %s", async (status, outcome) => {
		const { notes, ticket, refused, shown, answers } = setup();
		notes.list(listed("stara"), ticket());
		answers(fail(status));

		expect(await notes.save("a", "nowa")).toBe(outcome);

		expect(shown()).toEqual({ a: "stara" });
		expect(refused).toEqual([]);
	});

	it.each([401, 403])("reports a refusal with %i", async (status) => {
		const { notes, refused, shown, answers } = setup();
		answers(fail(status));

		expect(await notes.save("a", "nowa")).toBe("failed");

		expect(refused).toEqual([status]);
		expect(shown()).toEqual({});
	});
});

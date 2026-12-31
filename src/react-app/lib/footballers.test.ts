import { describe, expect, it } from "vitest";
import {
	clipCountText,
	excerpt,
	ordersText,
	search,
	someoneWaits,
	startTab,
	waitingFirst,
} from "./footballers.ts";

const footballer = (name: string, waiting: number) => ({
	id: name,
	name,
	email: `${name}@example.com`,
	waiting,
	reels: 0,
	clips: 0,
});

describe("waitingFirst", () => {
	it("puts those who wait first and keeps the given order otherwise", () => {
		const given = [footballer("Adam", 0), footballer("Bartek", 1), footballer("Czarek", 0), footballer("Darek", 3)];

		expect(waitingFirst(given).map(({ name }) => name)).toEqual(["Bartek", "Darek", "Adam", "Czarek"]);
	});
});

describe("the words of the list", () => {
	it.each([
		[1, "1 zamówienie"],
		[2, "2 zamówienia"],
		[5, "5 zamówień"],
		[12, "12 zamówień"],
		[22, "22 zamówienia"],
	])("says %i orders as %s", (count, text) => {
		expect(ordersText(count)).toBe(text);
	});

	it.each([
		[0, "Brak klipów"],
		[1, "1 klip"],
		[2, "2 klipy"],
		[5, "5 klipów"],
		[12, "12 klipów"],
		[22, "22 klipy"],
	])("says %i clips as %s", (count, text) => {
		expect(clipCountText(count)).toBe(text);
	});
});

describe("someoneWaits", () => {
	it("is true only for a footballer, never for an unknown account", () => {
		expect(someoneWaits({ footballers: [footballer("Adam", 0)], unknown: [{ id: "x", waiting: 2, reels: 0, clips: 0 }] })).toBe(false);
		expect(someoneWaits({ footballers: [footballer("Adam", 1)], unknown: [] })).toBe(true);
	});
});

describe("startTab", () => {
	it.each([
		[{ waiting: 1, reels: 2 }, "orders"],
		[{ waiting: 1, reels: 0 }, "orders"],
		[{ waiting: 0, reels: 2 }, "reels"],
		[{ waiting: 0, reels: 0 }, "clips"],
	])("opens %j on %s", (counts, tab) => {
		expect(startTab(counts)).toBe(tab);
	});
});

describe("excerpt", () => {
	it.each([
		["Zrób dynamicznie,\n  z muzyką", "Zrób dynamicznie, z muzyką"],
		["Muzyka: https://example.com/a i szybko", "Muzyka: i szybko"],
		["https://example.com/a", "3 klipy"],
		["", "3 klipy"],
		["   \n ", "3 klipy"],
	])("shortens %j to %j", (notes, text) => {
		expect(excerpt(notes, 3)).toBe(text);
	});
});

describe("search", () => {
	const people = [
		{ name: "Jan Zając", email: "jan@klub.pl" },
		{ name: "Łukasz Nowak", email: "lukasz@example.com" },
		{ name: null, email: null },
	];
	const found = (query: string) => search(people, query).map(({ name }) => name);

	it.each([
		["zajac", ["Jan Zając"]],
		["Zając", ["Jan Zając"]],
		["Łuk", ["Łukasz Nowak"]],
		["luk", ["Łukasz Nowak"]],
		["klub.pl", ["Jan Zając"]],
		["  nowak  ", ["Łukasz Nowak"]],
		["kowalski", []],
		["nieznany pilkarz", [null]],
	])("finds %j", (query, names) => {
		expect(found(query)).toEqual(names);
	});

	it("gives everyone for an empty search", () => {
		expect(search(people, "  ")).toEqual(people);
	});
});

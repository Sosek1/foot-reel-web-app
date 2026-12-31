import { describe, expect, it } from "vitest";
import type { AdminOrder, FootballerOrder, PoolClip } from "./api.ts";
import { keepAdminOrderLinks, keepClipLinks, keepOrderLinks } from "./keep-links.ts";

const link = (file: string, time: string) =>
	`https://r2.example/${file}.jpg?X-Amz-Expires=3600&X-Amz-Date=20261231T${time}Z&X-Amz-Signature=${time}`;

const clip = (picture: string) => ({ id: "c", name: "a.mp4", picture }) as PoolClip;
const order = (pictures: string[], reel: string | null) =>
	({ id: "o", pictures, reel: reel && { id: "r", picture: reel } }) as FootballerOrder;

describe("keepClipLinks", () => {
	const after = (old: string, next: string) =>
		keepClipLinks({ clips: [clip(old)] }, { clips: [clip(next)] }).clips[0]!.picture;

	it("keeps a young link to the same picture", () => {
		expect(after(link("a", "100000"), link("a", "102959"))).toBe(link("a", "100000"));
	});

	it("takes the new link once the old one is half an hour old", () => {
		expect(after(link("a", "100000"), link("a", "103000"))).toBe(link("a", "103000"));
	});

	it("never gives the link of another picture", () => {
		expect(after(link("a", "100000"), link("b", "100100"))).toBe(link("b", "100100"));
	});

	it("leaves an address it cannot read", () => {
		expect(after("x", "x?new")).toBe("x?new");
	});

	it("takes everything else, and which clips there are, from the new answer", () => {
		const next = { ...clip(link("a", "100100")), removedAt: "2026-12-31T10:01:00Z" };
		const old = [clip(link("a", "100000")), clip(link("gone", "100000"))];
		expect(keepClipLinks({ clips: old }, { clips: [next] })).toEqual({
			clips: [{ ...next, picture: link("a", "100000") }],
		});
	});
});

describe("keepOrderLinks", () => {
	it("keeps the clips' pictures and the reel's", () => {
		const old = order([link("a", "100000"), link("b", "100000")], link("r", "100000"));
		const next = order([link("a", "100100")], link("r", "100100"));
		expect(keepOrderLinks({ orders: [old] }, { orders: [next] }).orders).toEqual([
			order([link("a", "100000")], link("r", "100000")),
		]);
	});

	it("leaves an order without a reel without one", () => {
		const next = order([link("a", "100100")], null);
		expect(keepOrderLinks({ orders: [] }, { orders: [next] }).orders).toEqual([next]);
	});
});

describe("keepAdminOrderLinks", () => {
	const detail = (pictures: (string | null)[], reel: string | null) =>
		({
			id: "o",
			clips: pictures.map((picture, index) => ({ id: String(index), picture })),
			reel: reel && { id: "r", picture: reel },
		}) as AdminOrder;

	it("keeps young links to the clips' pictures and the reel's", () => {
		const old = detail([link("a", "100000"), null], link("r", "100000"));
		const next = detail([link("a", "100100"), null], link("r", "100100"));
		expect(keepAdminOrderLinks(old, next)).toEqual(
			detail([link("a", "100000"), null], link("r", "100000")),
		);
	});

	it("replaces old ones", () => {
		const old = detail([link("a", "100000")], link("r", "100000"));
		const next = detail([link("a", "103000")], link("r", "103000"));
		expect(keepAdminOrderLinks(old, next)).toEqual(next);
	});

	it("leaves a clip that lost its picture without one, and an order without a reel", () => {
		const old = detail([link("a", "100000")], link("r", "100000"));
		const next = detail([null], null);
		expect(keepAdminOrderLinks(old, next)).toEqual(next);
	});
});

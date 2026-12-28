import { describe, expect, it } from "vitest";
import { linkParts, sentAt } from "./notes.ts";

const links = (text: string) => linkParts(text).flatMap(({ href }) => (href ? [href] : []));

describe("links in notes", () => {
	it("makes links of http and https addresses and keeps every character", () => {
		const text = "coś jak https://example.com/a?b=1, albo (http://x.pl/y). Dzięki";
		const parts = linkParts(text);

		expect(links(text)).toEqual(["https://example.com/a?b=1", "http://x.pl/y"]);
		expect(parts.map((part) => part.text).join("")).toBe(text);
	});

	it.each([
		"javascript:alert(1)",
		"data:text/html,<script>alert(1)</script>",
		"ftp://example.com",
		"www.example.com",
		"https://",
		'<a href="javascript:alert(1)">tu</a>',
	])("leaves %s as plain text", (text) => {
		expect(links(text)).toEqual([]);
		expect(linkParts(text).map((part) => part.text).join("")).toBe(text);
	});

	it("takes only the address out of HTML around it", () => {
		expect(links('<a href="https://x.pl">javascript:alert(1)</a>')).toEqual(["https://x.pl/"]);
	});

	it("gives no parts for no notes", () => {
		expect(linkParts("")).toEqual([]);
	});
});

describe("when an order was sent", () => {
	it("is named by day, month and time on this phone", () => {
		expect(sentAt(new Date(2026, 11, 27, 21, 36).toISOString())).toBe("27 grudnia, 21:36");
		expect(sentAt(new Date(2027, 0, 3, 9, 5).toISOString())).toBe("3 stycznia, 09:05");
	});
});

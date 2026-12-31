import { describe, expect, it } from "vitest";
import { linkParts, orderSize, readNotes, sentAt } from "./notes.ts";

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

describe("an order's size", () => {
	it("is the clips' count with the time they were sent", () => {
		const at = new Date(2026, 11, 28, 20, 14).toISOString();
		expect(orderSize(4, at)).toBe("4 klipy, godz. 20:14");
		expect(orderSize(1, at)).toBe("1 klip, godz. 20:14");
		expect(orderSize(5, at)).toBe("5 klipów, godz. 20:14");
	});
});

describe("reading an order's notes", () => {
	it("gives no text for notes that are only links", () => {
		expect(readNotes("https://www.youtube.com/watch?v=1\n  http://x.pl/a \n")).toEqual({
			text: "",
			links: [
				{ text: "youtube.com/watch?v=1", href: "https://www.youtube.com/watch?v=1" },
				{ text: "x.pl/a", href: "http://x.pl/a" },
			],
		});
	});

	it("takes a link alone on its line out of the text with the line", () => {
		const { text, links } = readNotes("Muzyka:\nhttps://x.pl/song\nszybkie cięcia");
		expect(text).toBe("Muzyka:\nszybkie cięcia");
		expect(links).toEqual([{ text: "x.pl/song", href: "https://x.pl/song" }]);
	});

	it("leaves links within a sentence in it, in their short form", () => {
		const { text, links } = readNotes(
			"Coś jak https://www.a.pl/1, a muzyka z http://WWW.b.pl/2.",
		);
		expect(text).toBe("Coś jak a.pl/1, a muzyka z b.pl/2.");
		expect(links.map((link) => link.text)).toEqual(["a.pl/1", "b.pl/2"]);
		expect(links[1]!.href).toBe("http://www.b.pl/2");
	});

	it("drops a line with nothing but links and punctuation", () => {
		expect(readNotes("- https://a.pl\n- https://b.pl, https://c.pl").text).toBe("");
	});

	it("trims the text and keeps the lines between", () => {
		expect(readNotes("  Raz\n\nDwa  \n")).toEqual({ text: "Raz\n\nDwa", links: [] });
		expect(readNotes("")).toEqual({ text: "", links: [] });
	});
});

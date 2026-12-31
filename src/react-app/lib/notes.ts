// How a sent order reads: its notes, which are plain text apart from web addresses, and its time.
import { clipsText } from "./watching.ts";

export type NotePart = { text: string; href?: string };

/** An address runs to the next space or bracket of HTML; punctuation after it is not its end. */
const ADDRESS = /https?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)\]]/gi;

function address(text: string) {
	try {
		const url = new URL(text);
		return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined;
	} catch {
		return undefined;
	}
}

export function linkParts(notes: string): NotePart[] {
	const parts: NotePart[] = [];
	let from = 0;
	for (const match of notes.matchAll(ADDRESS)) {
		const href = address(match[0]);
		if (!href) continue;
		if (match.index > from) parts.push({ text: notes.slice(from, match.index) });
		parts.push({ text: match[0], href });
		from = match.index + match[0].length;
	}
	if (from < notes.length) parts.push({ text: notes.slice(from) });
	return parts;
}

const DAY = new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "long" });
const TIME = new Intl.DateTimeFormat("pl-PL", { hour: "2-digit", minute: "2-digit" });

export const sentDay = (createdAt: string) => DAY.format(new Date(createdAt));

export function sentAt(createdAt: string) {
	const date = new Date(createdAt);
	return `${DAY.format(date)}, ${TIME.format(date)}`;
}

export const orderSize = (count: number, createdAt: string) =>
	`${clipsText(count)}, godz. ${TIME.format(new Date(createdAt))}`;

/** An address as it is read aloud, without what every address starts with. */
const short = (address: string) => address.replace(/^https?:\/\/(www\.)?/i, "");

/**
 * The notes as the administrator reads them: the text, and every address listed apart. A line with
 * nothing but addresses leaves the text; an address among words stays, in its short form.
 */
export function readNotes(notes: string) {
	const links: { text: string; href: string }[] = [];
	const lines: string[] = [];
	for (const line of notes.split("\n")) {
		const parts = linkParts(line);
		for (const { text, href } of parts) if (href) links.push({ text: short(text), href });
		const words = parts.map((part) => (part.href ? "" : part.text)).join("");
		if (parts.some((part) => part.href) && !/[\p{L}\p{N}]/u.test(words)) continue;
		lines.push(parts.map((part) => (part.href ? short(part.text) : part.text)).join(""));
	}
	return { text: lines.join("\n").trim(), links };
}

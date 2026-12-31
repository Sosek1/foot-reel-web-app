// The rules of the administrator's footballers, apart from the screens.
import type { FootballerList, ListedFootballer } from "./api.ts";
import { linkParts } from "./notes.ts";
import { clipsText, form } from "./watching.ts";

/** Those who wait for a reel come first; otherwise the given order stays. */
export const waitingFirst = <T extends { waiting: number }>(list: readonly T[]) => [
	...list.filter(({ waiting }) => waiting > 0),
	...list.filter(({ waiting }) => waiting === 0),
];

export const ordersText = (count: number) =>
	`${count} ${form(count, "zamówienie", "zamówienia", "zamówień")}`;

export const clipCountText = (count: number) => (count === 0 ? "Brak klipów" : clipsText(count));

/** An unknown account is not counted: it is nobody's to wait. */
export const someoneWaits = ({ footballers }: FootballerList) =>
	footballers.some((footballer: ListedFootballer) => footballer.waiting > 0);

/** The tabs of a footballer's page. */
export type PageTab = "orders" | "reels" | "clips";

/** What a footballer's page opens on: what waits, else what is ready, else the clips. */
export const startTab = ({ waiting, reels }: { waiting: number; reels: number }): PageTab =>
	waiting > 0 ? "orders" : reels > 0 ? "reels" : "clips";

/** A sent order's notes on one line, without web addresses; its number of clips when none is left. */
export function excerpt(notes: string, clipCount: number) {
	const words = linkParts(notes)
		.filter((part) => !part.href)
		.map((part) => part.text)
		.join("");
	return words.replace(/\s+/g, " ").trim() || clipsText(clipCount);
}

/** As typed into the search field: letter case and Polish letters do not matter. */
const plain = (text: string) =>
	text
		.toLowerCase()
		.replace(/ł/g, "l")
		.normalize("NFD")
		.replace(/\p{Mark}/gu, "");

/** Those whose "name e-mail" holds the query. An account without a name goes by what is shown. */
export function search<T extends { name: string | null; email: string | null }>(
	list: readonly T[],
	query: string,
) {
	const wanted = plain(query.trim());
	return list.filter(({ name, email }) =>
		plain(name === null ? "Nieznany piłkarz" : `${name} ${email}`).includes(wanted),
	);
}

// The rules of the administrator's footballers, apart from the screens.
import type { FootballerList, ListedFootballer } from "./api.ts";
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

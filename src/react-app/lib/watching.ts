// The rules of watching one's clips, apart from the screen: no React, DOM, storage or clock.
// A place in the list is an index into the pool; the place after the last clip is the end screen.

import type { ClipReel } from "./clip-reels";

export type WatchableClip = {
	id: string;
	url: string;
	picture: string;
	/** Saved, as far as the server knew when it was asked. */
	marked: boolean;
	/** In an order that was sent. */
	inReel: boolean;
	/** Those orders, newest first. An answer from before the reels were listed has none. */
	reels?: ClipReel[];
	/** Watched, as far as the server knew when it was asked. */
	watched: boolean;
	/** The note on the clip as the server knew it, empty when there is none. */
	note: string;
};

/** The server's answer: the footballer's pool, and the clips they removed, kept apart. */
export type ClipList = { clips: WatchableClip[]; removed: WatchableClip[] };

/** Every clip the footballer knows of, for what a removal does not take away, like a sent reel. */
export const knownClips = (list: ClipList) => [...list.clips, ...list.removed];

/** Kept on the phone. */
export type Memory = {
	/** The pool in its order, as of the last "Oglądaj". A clip not among them is new. */
	ids: string[];
	/** The clip where they stopped, or null for the end screen. */
	at: string | null;
};

export type StartKind = "first" | "new" | "continue" | "end";

export type Start = { index: number; kind: StartKind };

const HIDDEN_BEFORE_FETCH_MS = 5 * 60_000;
/** Links last 60 minutes. */
const LINK_AGE_LIMIT_MS = 50 * 60_000;
/** How long a clip that should play may show no progress. */
export const STALL_LIMIT_MS = 15_000;

/**
 * Which clip each of the three video elements holds. The clip at index `i` always uses element
 * `i % 3`, so moving by one changes only the element that leaves the window.
 */
export function elementClips(current: number, count: number): (number | null)[] {
	const clips: (number | null)[] = [null, null, null];
	for (let i = current - 1; i <= current + 1; i++) {
		if (i >= 0 && i < count) clips[i % 3] = i;
	}
	return clips;
}

export function startAt(memory: Memory | null, ids: string[]): Start {
	if (!memory) return { index: 0, kind: "first" };

	const seen = new Set(memory.ids);
	const fresh = ids.filter((id) => !seen.has(id));
	if (fresh.length > 0) return { index: ids.indexOf(fresh[0]!), kind: "new" };

	const end: Start = { index: ids.length, kind: "end" };
	if (memory.at === null) return end;
	// The clip itself, or if it was deleted the nearest one after it that is still there.
	const stopped = memory.ids.indexOf(memory.at);
	const following = stopped < 0 ? [] : memory.ids.slice(stopped + 1);
	for (const id of [memory.at, ...following]) {
		const index = ids.indexOf(id);
		if (index >= 0) return { index, kind: "continue" };
	}
	return end;
}

/** What is remembered once a list is taken as seen: "Oglądaj" and "Obejrzyj od początku". */
export const seenMemory = (ids: string[], at: string | null): Memory => ({ ids, at });

export const writeMemory = (memory: Memory) => JSON.stringify(memory);

/** Accepts any text, and gives nothing for a bad one. */
export function readMemory(text: string | null): Memory | null {
	if (text === null) return null;
	try {
		const value: unknown = JSON.parse(text);
		if (typeof value !== "object" || value === null) return null;
		const { ids, at } = value as Record<string, unknown>;
		if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string")) return null;
		return typeof at === "string" || at === null ? { ids, at } : null;
	} catch {
		return null;
	}
}

export const returnFetches = (hiddenForMs: number) => hiddenForMs >= HIDDEN_BEFORE_FETCH_MS;

/**
 * Where the welcome shows after coming back to an open page, or null when nothing is new.
 * Before the first "Oglądaj" on this phone, "new" means not yet in the list on screen.
 */
export function returnStart(memory: Memory | null, shown: string[], fetched: string[]): Start | null {
	const known = new Set(memory?.ids ?? shown);
	return fetched.some((id) => !known.has(id)) ? startAt(memory, fetched) : null;
}

/**
 * What a list fetched again changes while watching: the links, never the order or the number of
 * clips. A clip that is gone keeps its old link and is named.
 */
export function relink(watched: WatchableClip[], fetched: WatchableClip[]) {
	const links = new Map(fetched.map((clip) => [clip.id, clip]));
	return {
		clips: watched.map((clip) => {
			const fresh = links.get(clip.id);
			return fresh ? { ...clip, url: fresh.url, picture: fresh.picture } : clip;
		}),
		gone: watched.filter(({ id }) => !links.has(id)).map(({ id }) => id),
	};
}

export const linksAreOld = (fetchedAt: number, now: number) => now - fetchedAt > LINK_AGE_LIMIT_MS;

/** Far longer than a clip, so one that always breaks at the same place is not retried for ever. */
const FAILURE_FORGOTTEN_MS = 10 * 60_000;

/** A clip is retried once by itself; after that the footballer is told. */
export const afterFailure = (failedAt: number | undefined, now: number) =>
	failedAt === undefined || now - failedAt > FAILURE_FORGOTTEN_MS ? "retry" : "show";

/** Polish has one form for 1, one for 2-4 (but not 12-14), and one for the rest. */
export function form(count: number, one: string, few: string, many: string) {
	if (count === 1) return one;
	const [unit, pair] = [count % 10, count % 100];
	return unit >= 2 && unit <= 4 && (pair < 12 || pair > 14) ? few : many;
}

export function savedText(count: number) {
	return `${count} ${form(count, "zapisany klip", "zapisane klipy", "zapisanych klipów")}`;
}

export const clipsText = (count: number) => `${count} ${form(count, "klip", "klipy", "klipów")}`;

/** A sent order's line on the administrator's list. */
export const orderText = (count: number, hasReel: boolean) =>
	`${clipsText(count)}, ${hasReel ? "rolka gotowa" : "do montażu"}`;

export const toSendText = (count: number) => `${clipsText(count)} do montażu`;

export const sentText = (count: number) =>
	`${clipsText(count)} ${form(count, "poszedł", "poszły", "poszło")} do montażu`;

const toWatch = (count: number) => `${clipsText(count)} do obejrzenia`;

const leftText = (count: number) =>
	`${form(count, "Został", "Zostały", "Zostało")} ${toWatch(count)}`;

const SAVE_THEM = "Zapisz te, z których chcesz mieć rolkę.";

/**
 * The welcome over the clips. `total` is the pool, `left` is what "Nowe" counts, and `saved` the saved
 * clips that are not in a reel yet. The first case that fits applies.
 */
export function welcomeText({ total, left, saved }: { total: number; left: number; saved: number }) {
	const go = "Oglądaj dalej";
	// Every clip was removed since the welcome came up. Beneath it "Cofnij" still brings one back.
	if (total === 0) {
		return { title: "Nie masz teraz żadnych klipów", text: "Nowe pojawią się tutaj po wgraniu.", button: go };
	}
	if (saved > 0) {
		const one = saved === 1;
		const text =
			left > 0
				? `${leftText(left)}. Zapisz kolejne albo zrób rolkę z ${one ? "tego, który już masz" : "tych, które już masz"}.`
				: `Wszystko obejrzane. Możesz zrobić z ${one ? "niego" : "nich"} rolkę.`;
		return { title: `Masz ${savedText(saved)}`, text, button: go };
	}
	if (left === total) {
		const text = `${SAVE_THEM} Kolejne klipy przesuwasz palcem w górę.`;
		return { title: `Masz ${toWatch(total)}`, text, button: "Oglądaj" };
	}
	if (left > 0) {
		const text = `${SAVE_THEM} Potem wybierzesz, które wysłać do montażu.`;
		return { title: leftText(left), text, button: go };
	}
	const text = "Obejrzyj klipy jeszcze raz i zapisz te, z których chcesz mieć rolkę.";
	return { title: "Wszystko obejrzane", text, button: go };
}

/** After the last clip. `fresh` counts the saved clips that are not in a reel yet. */
export function endText({ fresh, anySaved }: { fresh: number; anySaved: boolean }) {
	const title = "To już wszystkie klipy";
	if (fresh > 0) {
		const ask = fresh === 1 ? "Wyślij go do montażu." : "Wybierz najlepsze i wyślij do montażu.";
		return { title: "Czas na rolkę", text: `${title}, a Ty masz ${savedText(fresh)}. ${ask}` };
	}
	const text = anySaved
		? "Wszystkie zapisane były już w rolce."
		: "Żaden nie jest zapisany. Obejrzyj je jeszcze raz i zapisz choć jeden, żeby zrobić rolkę.";
	return { title, text };
}

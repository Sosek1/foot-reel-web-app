// The footballer's pool: fetching the list, where watching starts and what the phone remembers.
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { Marks, Trouble } from "@/lib/marks";
import {
	knownClips,
	linksAreOld,
	readMemory,
	relink,
	returnFetches,
	returnStart,
	seenMemory,
	startAt,
	writeMemory,
	type ClipList,
	type Memory,
	type Start,
	type WatchableClip,
} from "@/lib/watching";
import type { ClipReel } from "@/lib/clip-reels";
import { Player } from "./Player";
import type { Removal } from "./RemovedClip";

type Pool =
	| { kind: "loading" }
	| { kind: "failed" }
	| {
			kind: "ready";
			/** In an order that does not change while watching. */
			clips: WatchableClip[];
			current: number;
			welcome: Start | null;
			/** Grows whenever the list is taken in anew, and the screen has to move to `current`. */
			jump: number;
	  };

const idsOf = (clips: WatchableClip[]) => clips.map(({ id }) => id);

/** A list as it came, with the time it was asked for. */
type Listed = ClipList & { ticket: number };

const NOTHING: Listed = { clips: [], removed: [], ticket: 0 };

/** Storage can be full, blocked or missing; watching works without it. */
function storedMemory(key: string) {
	try {
		return readMemory(localStorage.getItem(key));
	} catch {
		return null;
	}
}

function storeMemory(key: string, memory: Memory) {
	try {
		localStorage.setItem(key, writeMemory(memory));
	} catch {
		// The place is then remembered only while the page is open.
	}
}

/** What the other screens may ask of the watching one, which owns the list. */
export type WatchControl = {
	/** The clip on screen, or null. */
	shownId: () => string | null;
	/** Fetches the list after an undo, or a change without a clear answer. If it cannot be had, the
	 * next `freshen` asks again. */
	fetchOwed: () => Promise<WatchableClip[] | null>;
	/** Fetches the list again, and answers with the known clips. */
	refresh: () => Promise<WatchableClip[] | null>;
	/** The same after the first list could not be had. */
	reload: () => void;
	/** The same, only when the links are getting old. */
	freshen: () => void;
	/**
	 * Starts watching at this clip of the newest list, without a welcome and without asking for
	 * anything first: a phone allows sound only from the tap itself.
	 */
	show: (clipId: string) => void;
};

export function Watch({
	userId,
	covered,
	onWelcome,
	onRefused,
	marks,
	saved,
	reels,
	trouble,
	notes,
	onNote,
	onList,
	onFailed,
	fresh,
	total,
	left,
	onMakeReel,
	onSound,
	onWatched,
	removedNow,
	removal,
	control,
}: {
	userId: string;
	/** Another tab lies over the clips. */
	covered: boolean;
	/** New clips came while the page was away: show the clips again. */
	onWelcome: () => void;
	onRefused: (status: 401 | 403) => void;
	marks: Marks;
	saved: ReadonlySet<string>;
	/** Clip ID to the reels that hold it. */
	reels: ReadonlyMap<string, ClipReel[]>;
	trouble: Trouble;
	/** Clip ID to note. */
	notes: ReadonlyMap<string, string>;
	onNote: (clipId: string, opener: HTMLElement) => void;
	/** Every list the server gives, for the rest of the footballer's screens, with its ticket. */
	onList: (list: ClipList, ticket: number) => void;
	/** Whether there is no list because it could not be had. */
	onFailed: (failed: boolean) => void;
	fresh: WatchableClip[];
	/** The welcome's numbers, the same as "Klipy" shows. */
	total: number;
	left: number;
	onMakeReel: () => void;
	onSound: (on: boolean) => void;
	onWatched: (clipId: string) => void;
	/** The clips removed at this moment, which no list on screen may take in. */
	removedNow: () => ReadonlySet<string>;
	/** What the player needs to remove a clip and to undo it. */
	removal: Removal;
	control: Ref<WatchControl>;
}) {
	const key = `foot-reel-place:${userId}`;
	const [pool, setPool] = useState<Pool>({ kind: "loading" });
	const [hidden, setHidden] = useState(() => document.visibilityState === "hidden");
	const [busy, setBusy] = useState(false);
	const memory = useRef<Memory | null>(null);
	const poolRef = useRef(pool);
	const fetchedAt = useRef(0);
	/** The newest list the server gave, the one the rest of the screens show. */
	const newest = useRef<Listed>(NOTHING);
	/** A change asked for a list that has not come yet: only one asked for after this ticket will do. */
	const owed = useRef<number | null>(null);
	/** How many times a list was taken in. An answer asked for before the last time comes too late. */
	const jumps = useRef(0);
	/** A return was due a look for new clips, but the list could not be had. */
	const lookOwed = useRef(false);

	useEffect(() => {
		poolRef.current = pool;
	}, [pool]);

	/** The pool without the clips that are removed now, whatever the list says. */
	const present = useCallback(
		(list: ClipList) => {
			const removed = removedNow();
			return list.clips.filter(({ id }) => !removed.has(id));
		},
		[removedNow],
	);

	/** The list as the server has it now, or null when it could not be had. */
	const fetchList = useCallback(async () => {
		const asked = Date.now();
		const ticket = marks.ticket();
		const result = await api<ClipList>("/api/clips");
		if (result.ok) {
			fetchedAt.current = Math.max(fetchedAt.current, asked);
			// A newer list has arrived meanwhile: that one is the answer.
			if (ticket < newest.current.ticket) return newest.current;
			const list = { ...result.data, ticket };
			marks.list(
				knownClips(list)
					.filter((clip) => clip.marked)
					.map((clip) => clip.id),
				ticket,
			);
			if (owed.current !== null && ticket > owed.current) owed.current = null;
			newest.current = list;
			onList(list, ticket);
			return list;
		}
		if (result.status === 401 || result.status === 403) onRefused(result.status);
		return null;
	}, [marks, onList, onRefused]);

	const takeIn = useCallback((clips: WatchableClip[], current: number, welcome: Start | null) => {
		// An empty pool leaves nothing to interrupt, so it does not make other answers late.
		if (clips.length > 0) jumps.current++;
		setPool({ kind: "ready", clips, current, welcome, jump: jumps.current });
	}, []);

	/** New links for the clips already on screen, removed ones too; the order stays. */
	const relinked = useCallback((fetched: ClipList) => {
		setPool((old) =>
			old.kind === "ready"
				? { ...old, clips: relink(old.clips, knownClips(fetched)).clips }
				: old,
		);
	}, []);

	/** As on opening the app: at the welcome, or at the end screen when nothing waits. */
	const open = useCallback(
		(clips: WatchableClip[], start: Start) => {
			takeIn(clips, start.index, start.kind === "end" || clips.length === 0 ? null : start);
		},
		[takeIn],
	);

	const load = useCallback(() => {
		const asked = jumps.current;
		return fetchList().then((list) => {
			if (list && asked !== jumps.current) relinked(list);
			else if (list) {
				const clips = present(list);
				open(clips, startAt(memory.current, idsOf(clips)));
			} else {
				setPool((old) => (old.kind === "ready" && old.clips.length > 0 ? old : { kind: "failed" }));
			}
		});
	}, [fetchList, open, present, relinked]);

	useEffect(() => {
		memory.current = storedMemory(key);
		void load();
	}, [key, load]);

	const refresh = useCallback(
		() =>
			fetchList().then((fetched) => {
				if (!fetched) return null;
				relinked(fetched);
				return knownClips(fetched);
			}),
		[fetchList, relinked],
	);

	const reload = useCallback(() => {
		setPool({ kind: "loading" });
		void load();
	}, [load]);

	// Without a list there is nothing to disturb, so it is asked for again as soon as it may come.
	const failed = pool.kind === "failed";
	useEffect(() => {
		onFailed(failed);
		if (!failed) return;
		const retry = () => {
			if (document.visibilityState === "visible") reload();
		};
		window.addEventListener("online", retry);
		document.addEventListener("visibilitychange", retry);
		return () => {
			window.removeEventListener("online", retry);
			document.removeEventListener("visibilitychange", retry);
		};
	}, [failed, onFailed, reload]);

	const remember = useCallback(
		(clips: WatchableClip[], at: string | null) => {
			// Removed clips were seen too: an undo must not make the welcome call them new.
			const ids = new Set([...idsOf(clips), ...idsOf(newest.current.removed), ...removedNow()]);
			memory.current = seenMemory([...ids], at);
			storeMemory(key, memory.current);
		},
		[key, removedNow],
	);

	useImperativeHandle(
		control,
		() => ({
			shownId: () => {
				const shown = poolRef.current;
				return shown.kind === "ready" ? (shown.clips[shown.current]?.id ?? null) : null;
			},
			fetchOwed: () => {
				owed.current = marks.ticket();
				return refresh();
			},
			refresh,
			reload,
			freshen: () => {
				const { kind } = poolRef.current;
				if (kind === "failed") reload();
				else if (
					kind === "ready" &&
					(owed.current !== null || linksAreOld(fetchedAt.current, Date.now()))
				) {
					void refresh();
				}
			},
			// The pool on screen counts as seen from now on, as after "Oglądaj".
			show: (clipId) => {
				const clips = present(newest.current);
				const index = clips.findIndex(({ id }) => id === clipId);
				if (index < 0) return;
				remember(clips, clipId);
				takeIn(clips, index, null);
			},
		}),
		[marks, present, refresh, reload, remember, takeIn],
	);

	const current = pool.kind === "ready" ? pool.current : null;
	useEffect(() => {
		if (current !== null && linksAreOld(fetchedAt.current, Date.now())) void refresh();
	}, [current, refresh]);

	useEffect(() => {
		let hiddenAt: number | null = null;

		async function comeBack(away: number) {
			const shown = poolRef.current;
			if (shown.kind !== "ready") return;
			const look = lookOwed.current || returnFetches(away);
			if (!look && !linksAreOld(fetchedAt.current, Date.now())) return;
			const asked = jumps.current;
			const known = idsOf([...shown.clips, ...newest.current.removed]);
			const fetched = await fetchList();
			lookOwed.current = look && !fetched;
			if (!fetched) return;
			const start = look && asked === jumps.current
				? returnStart(
						memory.current,
						known,
						idsOf(present(fetched)),
					)
				: null;
			if (start) {
				open(present(fetched), start);
				onWelcome();
				return;
			}
			relinked(fetched);
		}

		function changed() {
			const gone = document.visibilityState === "hidden";
			setHidden(gone);
			if (gone) hiddenAt = Date.now();
			else if (hiddenAt !== null) {
				const away = Date.now() - hiddenAt;
				hiddenAt = null;
				void comeBack(away);
			}
		}

		document.addEventListener("visibilitychange", changed);
		return () => document.removeEventListener("visibilitychange", changed);
	}, [fetchList, open, onWelcome, present, relinked]);

	// The place, saved from "Oglądaj" on. Nothing is saved while a welcome is shown.
	useEffect(() => {
		if (pool.kind !== "ready" || pool.welcome || pool.clips.length === 0 || !memory.current) return;
		memory.current = { ids: memory.current.ids, at: pool.clips[pool.current]?.id ?? null };
		storeMemory(key, memory.current);
	}, [key, pool]);

	/** "Oglądaj": the pool on screen counts as seen from now on. */
	function begin() {
		if (pool.kind !== "ready") return;
		remember(pool.clips, pool.clips[pool.current]?.id ?? null);
		setPool({ ...pool, welcome: null });
	}

	async function restart() {
		setBusy(true);
		const asked = jumps.current;
		const fetched = await fetchList();
		setBusy(false);
		const shown = poolRef.current;
		if (shown.kind !== "ready") return;
		// They may have swiped back to the clips, or been shown new ones, while the list was coming.
		if (asked === jumps.current && shown.current === shown.clips.length) {
			const removed = removedNow();
			const clips = fetched ? present(fetched) : shown.clips.filter(({ id }) => !removed.has(id));
			remember(clips, clips[0]?.id ?? null);
			takeIn(clips, 0, null);
		} else if (fetched) relinked(fetched);
	}

	async function checkAgain() {
		setBusy(true);
		await load();
		setBusy(false);
	}

	if (pool.kind === "loading") {
		return (
			<div role="status" aria-label="Wczytuję klipy" className="flex h-full items-center justify-center">
				<LoaderCircle aria-hidden className="size-8 animate-spin" />
			</div>
		);
	}

	if (pool.kind === "failed") {
		return (
			<div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
				<p role="alert">Nie udało się pobrać klipów.</p>
				<Button className="h-12 px-6" onClick={reload}>
					Spróbuj ponownie
				</Button>
			</div>
		);
	}

	if (pool.clips.length === 0) {
		return (
			<div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
				<h1 className="text-xl font-semibold tracking-tight">Nie masz teraz żadnych klipów</h1>
				<p className="text-sm text-muted-foreground">Nowe pojawią się tutaj po wgraniu.</p>
				<Button variant="ghost" className="h-11 px-4" disabled={busy} onClick={() => void checkAgain()}>
					Sprawdź ponownie
				</Button>
			</div>
		);
	}

	return (
		<Player
			clips={pool.clips}
			current={pool.current}
			welcome={pool.welcome}
			jump={pool.jump}
			covered={covered}
			hidden={hidden}
			restarting={busy}
			onCurrent={(index) =>
				setPool((old) => (old.kind === "ready" ? { ...old, current: index } : old))
			}
			onBegin={begin}
			onRestart={() => void restart()}
			refresh={refresh}
			saved={saved}
			reels={reels}
			trouble={trouble}
			notes={notes}
			onNote={onNote}
			onSave={marks.tap}
			fresh={fresh}
			total={total}
			left={left}
			onMakeReel={onMakeReel}
			onSound={onSound}
			onWatched={onWatched}
			removal={removal}
		/>
	);
}

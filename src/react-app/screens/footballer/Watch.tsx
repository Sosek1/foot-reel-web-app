// The footballer's pool: fetching the list, where watching starts and what the phone remembers.
import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import {
	linksAreOld,
	readMemory,
	relink,
	returnFetches,
	returnStart,
	startAt,
	writeMemory,
	type Memory,
	type Start,
	type WatchableClip,
} from "@/lib/watching";
import { Player } from "./Player";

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

export function Watch({
	userId,
	covered,
	onWelcome,
	onRefused,
}: {
	userId: string;
	/** Another tab lies over the clips. */
	covered: boolean;
	/** New clips came while the page was away: show the clips again. */
	onWelcome: () => void;
	onRefused: (status: 401 | 403) => void;
}) {
	const key = `foot-reel-place:${userId}`;
	const [pool, setPool] = useState<Pool>({ kind: "loading" });
	const [hidden, setHidden] = useState(() => document.visibilityState === "hidden");
	const [busy, setBusy] = useState(false);
	const memory = useRef<Memory | null>(null);
	const poolRef = useRef(pool);
	const fetchedAt = useRef(0);
	const jumps = useRef(0);

	useEffect(() => {
		poolRef.current = pool;
	}, [pool]);

	/** The list as the server has it now, or null when it could not be had. */
	const fetchList = useCallback(async () => {
		const asked = Date.now();
		const result = await api<{ clips: WatchableClip[] }>("/api/clips");
		if (result.ok) {
			fetchedAt.current = Math.max(fetchedAt.current, asked);
			return result.data.clips;
		}
		if (result.status === 401 || result.status === 403) onRefused(result.status);
		return null;
	}, [onRefused]);

	const takeIn = useCallback((clips: WatchableClip[], current: number, welcome: Start | null) => {
		setPool({ kind: "ready", clips, current, welcome, jump: ++jumps.current });
	}, []);

	/** As on opening the app: at the welcome, or at the end screen when nothing waits. */
	const open = useCallback(
		(clips: WatchableClip[], start: Start) => {
			takeIn(clips, start.index, start.kind === "end" || clips.length === 0 ? null : start);
		},
		[takeIn],
	);

	const load = useCallback(
		() =>
			fetchList().then((clips) => {
				if (clips) open(clips, startAt(memory.current, idsOf(clips)));
				else setPool((old) => (old.kind === "ready" ? old : { kind: "failed" }));
			}),
		[fetchList, open],
	);

	useEffect(() => {
		memory.current = storedMemory(key);
		void load();
	}, [key, load]);

	/** New links for the clips already on screen; the order stays. */
	const relinked = useCallback((fetched: WatchableClip[]) => {
		setPool((old) =>
			old.kind === "ready" ? { ...old, clips: relink(old.clips, fetched).clips } : old,
		);
	}, []);

	const refresh = useCallback(
		() =>
			fetchList().then((fetched) => {
				if (fetched) relinked(fetched);
				return fetched;
			}),
		[fetchList, relinked],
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
			if (!returnFetches(away) && !linksAreOld(fetchedAt.current, Date.now())) return;
			const fetched = await fetchList();
			if (!fetched) return;
			const start = returnFetches(away)
				? returnStart(memory.current, idsOf(shown.clips), idsOf(fetched))
				: null;
			if (start) {
				open(fetched, start);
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
	}, [fetchList, open, onWelcome, relinked]);

	// The place, saved from "Oglądaj" on. Nothing is saved while a welcome is shown.
	useEffect(() => {
		if (pool.kind !== "ready" || pool.welcome || pool.clips.length === 0 || !memory.current) return;
		memory.current = { ids: memory.current.ids, at: pool.clips[pool.current]?.id ?? null };
		storeMemory(key, memory.current);
	}, [key, pool]);

	/** "Oglądaj": the pool on screen counts as seen from now on. */
	function begin() {
		if (pool.kind !== "ready") return;
		memory.current = { ids: idsOf(pool.clips), at: pool.clips[pool.current]?.id ?? null };
		storeMemory(key, memory.current);
		setPool({ ...pool, welcome: null });
	}

	async function restart() {
		setBusy(true);
		const fetched = await fetchList();
		setBusy(false);
		const shown = poolRef.current;
		if (shown.kind === "ready") takeIn(fetched ?? shown.clips, 0, null);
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
				<Button
					className="h-12 px-6"
					onClick={() => {
						setPool({ kind: "loading" });
						void load();
					}}
				>
					Spróbuj ponownie
				</Button>
			</div>
		);
	}

	if (pool.clips.length === 0) {
		return (
			<div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
				<h1 className="text-xl font-semibold tracking-tight">Nie ma jeszcze Twoich klipów</h1>
				<p className="text-sm text-muted-foreground">Pojawią się tutaj po wgraniu.</p>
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
		/>
	);
}

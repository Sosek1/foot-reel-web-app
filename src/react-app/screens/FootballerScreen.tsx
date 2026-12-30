import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { Clapperboard, Grid3x3, SquarePlay } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { createClipNotes } from "@/lib/clip-notes";
import { createDraft, type Order } from "@/lib/draft";
import { initials } from "@/lib/initials";
import type { LibraryFilter } from "@/lib/library";
import { createMarks, type Marks, type MarkStorage } from "@/lib/marks";
import { useStillPage } from "@/lib/still-page";
import { createViews } from "@/lib/views";
import { useBack } from "@/lib/use-back";
import { useOrders } from "@/lib/use-orders";
import type { WatchableClip } from "@/lib/watching";
import { ClipPreview } from "./footballer/ClipPreview";
import { Library } from "./footballer/Library";
import { NewReel } from "./footballer/NewReel";
import { NewReelNoList } from "./footballer/NoList";
import { NoteDrawer } from "./footballer/NoteDrawer";
import { Reel } from "./footballer/Reel";
import { ReelFullScreen } from "./footballer/ReelFullScreen";
import { ReelNotes } from "./footballer/ReelNotes";
import { ReelPlayer } from "./footballer/ReelPlayer";
import { ReelSaving } from "./footballer/ReelSaving";
import { Reels } from "./footballer/Reels";
import { ReelSent } from "./footballer/ReelSent";
import { Watch, type WatchControl } from "./footballer/Watch";
import type { ScreenProps } from "./types";

/** How often taps that did not go through are tried again while the page is visible. */
const RETRY_MS = 30_000;

function storageOrNull(): MarkStorage | null {
	try {
		return localStorage;
	} catch {
		return null;
	}
}

/** Lets a queue send by itself, and try again when there is a reason to. */
function useSending(queue: { start: () => void; stop: () => void; resume: () => void }) {
	useEffect(() => {
		const retry = () => {
			if (document.visibilityState === "visible") queue.resume();
		};
		queue.start();
		window.addEventListener("online", retry);
		document.addEventListener("visibilitychange", retry);
		const timer = setInterval(retry, RETRY_MS);
		return () => {
			queue.stop();
			window.removeEventListener("online", retry);
			document.removeEventListener("visibilitychange", retry);
			clearInterval(timer);
		};
	}, [queue]);
}

/** The saved clips of one account: shown at once, sent one by one, tried again until they arrive. */
function useMarks(userId: string, onRefused: (status: 401 | 403) => void) {
	const [marks] = useState(() =>
		createMarks({
			account: userId,
			storage: storageOrNull(),
			send: (clipId, saved) =>
				api(`/api/clips/${clipId}/mark`, undefined, saved ? "PUT" : "DELETE", { keepalive: true }),
			onRefused,
		}),
	);
	useSending(marks);

	return { marks, ...useSyncExternalStore(marks.subscribe, marks.snapshot) };
}

/** The watched clips of one account, sent apart from the saves. */
function useViews(userId: string, onRefused: (status: 401 | 403) => void) {
	const [views] = useState(() =>
		createViews({
			account: userId,
			storage: storageOrNull(),
			send: (clipId) => api(`/api/clips/${clipId}/view`, undefined, "PUT", { keepalive: true }),
			onRefused,
		}),
	);
	useSending(views);

	return { views, watched: useSyncExternalStore(views.subscribe, views.snapshot) };
}

/** The notes on the clips of one account. */
function useClipNotes(marks: Marks, onRefused: (status: 401 | 403) => void) {
	const [clipNotes] = useState(() =>
		createClipNotes({
			ticket: marks.ticket,
			send: (clipId, note) => api(`/api/clips/${clipId}/note`, { note }, "PUT"),
			onRefused,
		}),
	);

	return { clipNotes, notes: useSyncExternalStore(clipNotes.subscribe, clipNotes.snapshot) };
}

type Over =
	| { kind: "pick" }
	| { kind: "preview"; clipId: string; readOnly?: boolean }
	| { kind: "reel"; order: Order }
	| { kind: "full"; orderId: string; reelId: string; url: string }
	/** `opener` is the button that opened the drawer, which gets the focus back. */
	| { kind: "note"; clipId: string; opener: HTMLElement }
	| { kind: "notes" }
	| { kind: "sent"; order: Order };

/** The unsent order of one account. */
function useDraft(
	userId: string,
	run: <T>(job: () => Promise<T>) => Promise<T>,
	onSent: (order: Order) => void,
	onRefused: (status: 401 | 403) => void,
) {
	const [draft] = useState(() =>
		createDraft({
			account: userId,
			storage: storageOrNull(),
			newId: () => crypto.randomUUID(),
			send: (id, clipIds, notes) => api(`/api/orders/${id}`, { clipIds, notes }, "PUT"),
			fetchOrders: () => api("/api/orders"),
			run,
			onSent,
			onRefused,
		}),
	);

	return { draft, unsent: useSyncExternalStore(draft.subscribe, draft.snapshot) };
}

/** The footballer's own frame: dark, full screen, with the menu floating over its foot. */
export function FootballerScreen({
	user,
	onLogOut,
	onRefused,
}: ScreenProps & { onRefused: (status: 401 | 403) => void }) {
	const [tab, setTab] = useState<"watch" | "library" | "reels" | "profile">("watch");
	const showClips = useCallback(() => setTab("watch"), []);
	const { marks, saved, trouble } = useMarks(user.id, onRefused);
	/** The newest list the server gave, or null before the first one. */
	const [latest, setLatest] = useState<WatchableClip[] | null>(null);
	/** There is no list, because it could not be had. */
	const [listFailed, setListFailed] = useState(false);
	/** Known to be in an order. That list was asked for, so it may not know yet. */
	const [sentNow, setSentNow] = useState<readonly string[]>([]);
	/** A send found clips that are gone, and the list is being fetched again. */
	const [rechecking, setRechecking] = useState(false);
	/** How many orders arrived since the screen opened. */
	const [sentCount, setSentCount] = useState(0);
	const [gone, setGone] = useState(false);
	const [sound, setSound] = useState(false);
	/** The reels' own setting, apart from the clips'. It lasts until the page is closed. */
	const [reelSound, setReelSound] = useState(false);
	/** Reels whose link said that they are no longer there. */
	const [removed, setRemoved] = useState<readonly string[]>([]);
	const { views, watched } = useViews(user.id, onRefused);
	const { clipNotes, notes } = useClipNotes(marks, onRefused);
	const watch = useRef<WatchControl>(null);
	/** Where "Klipy" was, while the app is open. */
	const [filter, setFilter] = useState<LibraryFilter>("new");
	const libraryScroll = useRef(0);
	useStillPage();

	/** One identity: the list is fetched again whenever it changes. */
	const onList = useCallback(
		(clips: WatchableClip[], ticket: number) => {
			setLatest(clips);
			clipNotes.list(clips, ticket);
			views.list(clips.filter((clip) => clip.watched).map((clip) => clip.id));
		},
		[views, clipNotes],
	);

	const onSent = useCallback((order: Order) => {
		setSentNow((ids) => [...ids, ...order.clipIds]);
		setSentCount((count) => count + 1);
	}, []);
	const { draft, unsent } = useDraft(user.id, marks.run, onSent, onRefused);
	const { back, screens } = useBack<Over>();

	/** An order that had arrived is no longer offered, and is shown as sent where it was open. */
	const check = useCallback(async () => {
		const order = await draft.check();
		const making = back.snapshot().some(({ kind }) => kind === "pick" || kind === "notes");
		if (order && making) back.replace({ kind: "sent", order });
	}, [back, draft]);

	// Left by a page that closed before it had an answer.
	useEffect(() => void check(), [check]);

	/** Added to those known: an order is never taken back, but an answer may be late. */
	const onOrders = useCallback(
		(orders: Order[]) => {
			setSentNow((ids) => [...new Set([...ids, ...orders.flatMap((order) => order.clipIds)])]);
			void check();
		},
		[check],
	);

	const { list: orders, load: loadOrders } = useOrders(onRefused, onOrders);
	const onReelGone = useCallback(
		(reelId: string) => {
			setRemoved((ids) => [...ids, reelId]);
			loadOrders();
		},
		[loadOrders],
	);

	// When "Rolki" opens, and after an order was sent.
	useEffect(() => {
		if (tab === "reels") loadOrders();
	}, [tab, sentCount, loadOrders]);

	// Coming back to the app, likely from the message saying that the reel is ready.
	const showsOrders = tab === "reels" || screens.some((over) => over.kind === "reel");
	useEffect(() => {
		const look = () => {
			if (showsOrders && document.visibilityState === "visible") loadOrders();
		};
		document.addEventListener("visibilitychange", look);
		return () => document.removeEventListener("visibilitychange", look);
	}, [showsOrders, loadOrders]);

	const pool = useMemo(() => latest ?? [], [latest]);
	const places = useMemo(() => new Map(pool.map((clip, index) => [clip.id, index + 1])), [pool]);
	const inReel = useMemo(
		() => new Set([...pool.filter((clip) => clip.inReel).map((clip) => clip.id), ...sentNow]),
		[pool, sentNow],
	);
	const savedClips = useMemo(() => pool.filter((clip) => saved.has(clip.id)), [pool, saved]);
	const fresh = useMemo(
		() => savedClips.filter((clip) => !inReel.has(clip.id)),
		[savedClips, inReel],
	);
	const picked = useMemo(() => new Set(unsent.clipIds), [unsent.clipIds]);
	const pickedClips = savedClips.filter((clip) => picked.has(clip.id));

	// Not before the first list: an empty pool would empty the picks.
	useEffect(() => {
		if (latest) {
			draft.keep(
				latest.map((clip) => clip.id),
				saved,
			);
		}
	}, [draft, latest, saved, unsent.clipIds]);

	function makeReel() {
		setGone(false);
		watch.current?.freshen();
		back.open({ kind: "pick" });
	}

	function toLibrary() {
		setTab("library");
		watch.current?.freshen();
	}

	function watchFrom(clipId: string) {
		watch.current?.show(clipId);
		setTab("watch");
	}

	function toWatching() {
		setTab("watch");
		back.clear();
	}

	/** The unsent order again: its notes, with picking beneath them. Without clips, only picking. */
	function sendAgain() {
		makeReel();
		if (unsent.clipIds.length > 0) back.open({ kind: "notes" });
	}

	function toReels() {
		setTab("reels");
		back.clear();
	}

	async function send() {
		back.block(true);
		const outcome = await draft.send();
		if (outcome.kind === "clips_gone") {
			setRechecking(true);
			await watch.current?.refresh();
			setRechecking(false);
			setGone(true);
		}
		back.block(false);
		if (outcome.kind === "sent") back.replace({ kind: "sent", order: outcome.order });
		else if (outcome.kind === "clips_gone") back.close();
	}

	const openNote = useCallback(
		(clipId: string, opener: HTMLElement) => back.open({ kind: "note", clipId, opener }),
		[back],
	);

	async function saveNote(clipId: string, text: string) {
		const top = () => back.snapshot()[back.snapshot().length - 1];
		const drawer = top();
		back.block(true);
		const outcome = await clipNotes.save(clipId, text);
		back.block(false);
		if (outcome === "saved") {
			// A clip with a note is one they want in a reel.
			if (text.trim() && !marks.snapshot().saved.has(clipId)) marks.tap(clipId, true);
			// The "sent" screen may have replaced the drawer meanwhile, and stays.
			if (top() === drawer) back.close();
		}
		return outcome;
	}

	const reload = () => watch.current?.reload();
	const refresh = useCallback(async () => (await watch.current?.refresh()) ?? null, []);
	const refreshList = useCallback(() => void refresh(), [refresh]);

	/** One screen of the stack. */
	function screen(over: Over, covered: boolean) {
		// Not the same as having no clips: the picks and notes are on the phone.
		if (!latest && (over.kind === "pick" || over.kind === "notes")) {
			return <NewReelNoList failed={listFailed} onRetry={reload} onBack={back.close} />;
		}
		switch (over.kind) {
			case "pick":
				return (
					<NewReel
						clips={savedClips}
						places={places}
						picked={picked}
						inReel={inReel}
						notes={notes}
						gone={gone}
						onToggle={draft.toggle}
						onPickAll={draft.pick}
						onPreview={(clipId) => back.open({ kind: "preview", clipId })}
						onContinue={() => {
							setGone(false);
							back.open({ kind: "notes" });
						}}
						onBack={back.close}
						onWatch={toWatching}
					/>
				);
			case "preview": {
				const clip = pool.find((item) => item.id === over.clipId);
				return (
					<ClipPreview
						clip={clip}
						sound={sound}
						saved={saved.has(over.clipId)}
						inReel={inReel.has(over.clipId)}
						onSave={over.readOnly ? undefined : (on) => marks.tap(over.clipId, on)}
						note={notes.get(over.clipId) ?? ""}
						onNote={(opener) => openNote(over.clipId, opener)}
						covered={covered}
						refresh={refresh}
						onClose={back.close}
					/>
				);
			}
			case "note":
				return (
					<NoteDrawer
						note={notes.get(over.clipId) ?? ""}
						inReel={inReel.has(over.clipId)}
						save={(text) => saveNote(over.clipId, text)}
						opener={over.opener}
						refresh={refreshList}
						onClose={back.close}
					/>
				);
			case "notes":
				return (
					<ReelNotes
						clips={pickedClips}
						places={places}
						notes={notes}
						draft={rechecking ? { ...unsent, status: "sending" } : unsent}
						onNotes={draft.setNotes}
						onSend={() => void send()}
						onBack={back.close}
					/>
				);
			case "sent":
				return (
					<ReelSent
						order={over.order}
						clips={pool}
						places={places}
						onWatch={toWatching}
						onReels={toReels}
					/>
				);
			case "reel": {
				const order =
					(orders.kind === "ready" && orders.orders.find(({ id }) => id === over.order.id)) ||
					over.order;
				const reel = order.reel && !removed.includes(order.reel.id) ? order.reel : null;
				return (
					<Reel
						order={order}
						player={
							reel && (
								<ReelPlayer
									key={reel.id}
									orderId={order.id}
									picture={reel.picture}
									sound={reelSound}
									onSound={setReelSound}
									covered={covered}
									onOpen={(url) =>
										back.open({ kind: "full", orderId: order.id, reelId: reel.id, url })
									}
									onGone={() => onReelGone(reel.id)}
									onRefused={onRefused}
								/>
							)
						}
						saving={
							reel && (
								<ReelSaving
									key={reel.id}
									orderId={order.id}
									reelId={reel.id}
									covered={covered}
									onGone={() => onReelGone(reel.id)}
									onRefused={onRefused}
								/>
							)
						}
						clips={pool}
						listed={latest !== null}
						places={places}
						notes={notes}
						onPreview={(clipId) => back.open({ kind: "preview", clipId, readOnly: true })}
						onAnother={() => (savedClips.length > 0 ? makeReel() : toWatching())}
						onBack={back.close}
					/>
				);
			}
			case "full":
				return (
					<ReelFullScreen
						orderId={over.orderId}
						url={over.url}
						sound={reelSound}
						onSound={setReelSound}
						onGone={() => onReelGone(over.reelId)}
						onRefused={onRefused}
						onClose={back.close}
					/>
				);
		}
	}

	const tabClass = (own: typeof tab) =>
		`flex flex-1 items-center justify-center rounded-full ${tab === own ? "text-foreground" : "text-muted-foreground"}`;

	return (
		<div className="fixed inset-x-0 top-0 mx-auto h-dvh w-full max-w-[430px] overflow-hidden bg-background text-foreground [--above-menu:calc(max(12px,env(safe-area-inset-bottom))+72px)]">
			<main className="h-full" inert={tab !== "watch" || screens.length > 0}>
				<h2 className="sr-only">Twoje klipy</h2>
				<Watch
					userId={user.id}
					covered={tab !== "watch" || screens.length > 0}
					onWelcome={showClips}
					onRefused={onRefused}
					marks={marks}
					saved={saved}
					inReel={inReel}
					trouble={trouble}
					notes={notes}
					onNote={openNote}
					onList={onList}
					onFailed={setListFailed}
					fresh={fresh}
					onMakeReel={makeReel}
					onSound={setSound}
					onWatched={views.see}
					control={watch}
				/>
			</main>

			{tab === "library" && (
				<section
					aria-label="Klipy"
					inert={screens.length > 0}
					className="absolute inset-0 bg-background"
				>
					<Library
						clips={pool}
						noList={latest ? null : listFailed ? "failed" : "loading"}
						onRetryList={reload}
						places={places}
						watched={watched}
						saved={saved}
						inReel={inReel}
						notes={notes}
						filter={filter}
						onFilter={setFilter}
						scrollRef={libraryScroll}
						onOpen={watchFrom}
						onMakeReel={makeReel}
						onWatch={toWatching}
					/>
				</section>
			)}

			{tab === "reels" && (
				<section
					aria-label="Rolki"
					inert={screens.length > 0}
					className="absolute inset-0 overflow-y-auto bg-background pb-(--above-menu)"
				>
					<Reels
						clips={pool}
						noList={latest ? null : listFailed ? "failed" : "loading"}
						onRetryList={reload}
						saved={savedClips}
						fresh={fresh}
						unsent={unsent.attempted && unsent.status !== "sending"}
						list={orders}
						onRetry={loadOrders}
						onOpen={(order) => back.open({ kind: "reel", order })}
						onMakeReel={makeReel}
						onSendAgain={sendAgain}
						onWatch={toWatching}
					/>
				</section>
			)}

			{tab === "profile" && (
				<section
					inert={screens.length > 0}
					aria-label="Profil"
					className="absolute inset-0 flex flex-col gap-4 overflow-y-auto bg-background px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-(--above-menu)"
				>
					<h1 className="text-xl font-semibold tracking-tight">Profil</h1>
					<div className="min-w-0">
						<p className="font-medium break-words">{user.name}</p>
						<p className="text-sm break-all text-muted-foreground">{user.email}</p>
					</div>
					<div className="border-t pt-2">
						<Button
							variant="ghost"
							className="h-14 w-full justify-start px-0 text-destructive"
							onClick={onLogOut}
						>
							Wyloguj
						</Button>
					</div>
				</section>
			)}

			{screens.length === 0 && (
				<nav
					aria-label="Menu główne"
					className="absolute inset-x-5 bottom-[max(12px,env(safe-area-inset-bottom))] flex h-14 rounded-full bg-card/82 px-2 shadow-[inset_0_0_0_1px_var(--border),0_6px_24px_rgba(0,0,0,.35)] backdrop-blur-xl backdrop-saturate-150"
				>
					<button
						type="button"
						aria-label="Oglądaj"
						aria-current={tab === "watch" ? "page" : undefined}
						onClick={showClips}
						className={tabClass("watch")}
					>
						<SquarePlay aria-hidden className="size-[26px]" />
					</button>
					<button
						type="button"
						aria-label="Klipy"
						aria-current={tab === "library" ? "page" : undefined}
						onClick={toLibrary}
						className={tabClass("library")}
					>
						<Grid3x3 aria-hidden className="size-[26px]" />
					</button>
					<button
						type="button"
						aria-label="Rolki"
						aria-current={tab === "reels" ? "page" : undefined}
						onClick={() => setTab("reels")}
						className={tabClass("reels")}
					>
						<span className="relative flex">
							<Clapperboard aria-hidden className="size-[26px]" />
							{fresh.length > 0 && (
								<span
									aria-hidden
									data-testid="reels-dot"
									className="absolute -top-0.5 -right-1 size-2 rounded-full bg-saved"
								/>
							)}
						</span>
					</button>
					<button
						type="button"
						aria-label="Profil"
						aria-current={tab === "profile" ? "page" : undefined}
						onClick={() => setTab("profile")}
						className={tabClass("profile")}
					>
						<span
							aria-hidden
							className="flex size-[30px] items-center justify-center rounded-full border-[1.75px] border-current text-xs font-semibold"
						>
							{initials(user.name)}
						</span>
					</button>
				</nav>
			)}

			{/* Each stays under the next, so that coming back finds it as it was. */}
			{screens.map((over, index) => (
				<div
					key={index}
					// The note's drawer lets the clip show through it. `isolate` keeps a screen's own
					// stacking below the next one.
					className={`absolute inset-0 isolate ${over.kind === "note" ? "" : "bg-background"}`}
					inert={index < screens.length - 1}
				>
					{screen(over, index < screens.length - 1)}
				</div>
			))}
		</div>
	);
}

import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { Clapperboard, Grid3x3, SquarePlay } from "lucide-react";
import { api } from "@/lib/api";
import { clipReels } from "@/lib/clip-reels";
import { createClipNotes } from "@/lib/clip-notes";
import { createClipRemovals, type RemovalFailure } from "@/lib/clip-removals";
import { createDraft, type Order } from "@/lib/draft";
import { initials } from "@/lib/initials";
import { library, type LibraryFilter } from "@/lib/library";
import { createMarks, type Marks, type MarkStorage } from "@/lib/marks";
import { useStillPage } from "@/lib/still-page";
import { createViews } from "@/lib/views";
import { useBack } from "@/lib/use-back";
import { useOrders } from "@/lib/use-orders";
import { knownClips, type ClipList } from "@/lib/watching";
import { ChangePassword } from "./footballer/ChangePassword";
import { ClipPreview } from "./footballer/ClipPreview";
import { Library } from "./footballer/Library";
import { NewReel } from "./footballer/NewReel";
import { NewReelNoList } from "./footballer/NoList";
import { NoteDrawer } from "./footballer/NoteDrawer";
import { Profile } from "./footballer/Profile";
import { Reel } from "./footballer/Reel";
import { ReelFullScreen } from "./footballer/ReelFullScreen";
import { ReelNotes } from "./footballer/ReelNotes";
import { ReelPlayer } from "./footballer/ReelPlayer";
import { ReelSaving } from "./footballer/ReelSaving";
import { Reels } from "./footballer/Reels";
import type { Removal } from "./footballer/RemovedClip";
import { ReelSent } from "./footballer/ReelSent";
import { Watch, type WatchControl } from "./footballer/Watch";
import type { ScreenProps } from "./types";

/** How often taps that did not go through are tried again while the page is visible. */
const RETRY_MS = 30_000;
/** How long the message about a clip that is no longer on screen stays. */
const NOTICE_MS = 6000;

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

/** The removed clips of one account. */
function useClipRemovals(marks: Marks, onRefused: (status: 401 | 403) => void) {
	const [removals] = useState(() =>
		createClipRemovals({
			ticket: marks.ticket,
			send: (clipId, removed) =>
				api(`/api/clips/${clipId}/removed`, undefined, removed ? "PUT" : "DELETE", {
					keepalive: true,
				}),
			onRefused,
		}),
	);

	return { removals, removed: useSyncExternalStore(removals.subscribe, removals.snapshot) };
}

type Over =
	| { kind: "pick" }
	| { kind: "preview"; clipId: string; readOnly?: boolean }
	| { kind: "reel"; order: Order }
	| { kind: "full"; orderId: string; reelId: string; url: string }
	/** `opener` is the button that opened the drawer, which gets the focus back. */
	| { kind: "note"; clipId: string; opener: HTMLElement }
	| { kind: "notes" }
	| { kind: "password" }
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
	const [latest, setLatest] = useState<(ClipList & { ticket: number }) | null>(null);
	/** There is no list, because it could not be had. */
	const [listFailed, setListFailed] = useState(false);
	/** Orders known since the list of clips was asked for, which may not name them yet. */
	const [sentNow, setSentNow] = useState<readonly Order[]>([]);
	/** A send found clips that are gone, and the list is being fetched again. */
	const [rechecking, setRechecking] = useState(false);
	/** How many orders arrived since the screen opened. */
	const [sentCount, setSentCount] = useState(0);
	const [gone, setGone] = useState(false);
	const [sound, setSound] = useState(false);
	/** Said in the profile until the footballer leaves it or opens a screen over it. */
	const [passwordChanged, setPasswordChanged] = useState(false);
	/** The reels' own setting, apart from the clips'. It lasts until the page is closed. */
	const [reelSound, setReelSound] = useState(false);
	/** Reels whose link said that they are no longer there. */
	const [goneReels, setGoneReels] = useState<readonly string[]>([]);
	const { views, watched } = useViews(user.id, onRefused);
	const { clipNotes, notes } = useClipNotes(marks, onRefused);
	const { removals, removed: removedIds } = useClipRemovals(marks, onRefused);
	const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
	const [goneClips, setGoneClips] = useState<ReadonlySet<string>>(new Set());
	const [failure, setFailure] = useState<RemovalFailure | null>(null);
	/** A new object for each message, so that each stays its full time. */
	const [notice, setNotice] = useState<{ text: string } | null>(null);
	const tabRef = useRef(tab);
	useEffect(() => {
		tabRef.current = tab;
	}, [tab]);
	const watch = useRef<WatchControl>(null);
	/** Where "Klipy" was, while the app is open. */
	const [filter, setFilter] = useState<LibraryFilter>("new");
	const libraryScroll = useRef(0);
	useStillPage();

	/** One identity: the list is fetched again whenever it changes. */
	const onList = useCallback(
		(list: ClipList, ticket: number) => {
			setLatest((old) => (old && ticket < old.ticket ? old : { ...list, ticket }));
			const known = knownClips(list);
			clipNotes.list(known, ticket);
			removals.list(
				list.removed.map((clip) => clip.id),
				ticket,
			);
			views.list(known.filter((clip) => clip.watched).map((clip) => clip.id));
		},
		[views, clipNotes, removals],
	);

	const onSent = useCallback((order: Order) => {
		setSentNow((old) => [...old, order]);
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
			// One of each ID, so that the list does not grow with every look.
			setSentNow((old) => [
				...new Map([...old, ...orders].map((order) => [order.id, order])).values(),
			]);
			void check();
		},
		[check],
	);

	const { list: orders, load: loadOrders } = useOrders(onRefused, onOrders);
	const onReelGone = useCallback(
		(reelId: string) => {
			setGoneReels((ids) => [...ids, reelId]);
			loadOrders();
		},
		[loadOrders],
	);

	// When "Rolki" or the profile, which counts them, opens, and after an order was sent.
	useEffect(() => {
		if (tab === "reels" || tab === "profile") loadOrders();
	}, [tab, sentCount, loadOrders]);

	// Coming back to the app, likely from the message saying that the reel is ready.
	const showsOrders =
		tab === "reels" || tab === "profile" || screens.some((over) => over.kind === "reel");
	useEffect(() => {
		const look = () => {
			if (showsOrders && document.visibilityState === "visible") loadOrders();
		};
		document.addEventListener("visibilitychange", look);
		return () => document.removeEventListener("visibilitychange", look);
	}, [showsOrders, loadOrders]);

	/** The clips that are offered: those not removed. */
	const pool = useMemo(
		() => (latest?.clips ?? []).filter((clip) => !removedIds.has(clip.id)),
		[latest, removedIds],
	);
	/** Removed ones too, for what a removal does not take away: sent reels and their clips. */
	const known = useMemo(() => (latest ? knownClips(latest) : []), [latest]);
	const places = useMemo(() => new Map(pool.map((clip, index) => [clip.id, index + 1])), [pool]);
	/** Clip ID to the reels that hold it. */
	const reels = useMemo(() => clipReels(known, sentNow), [known, sentNow]);
	const inReel = useMemo(() => new Set(reels.keys()), [reels]);
	const savedClips = useMemo(() => pool.filter((clip) => saved.has(clip.id)), [pool, saved]);
	const fresh = useMemo(
		() => savedClips.filter((clip) => !inReel.has(clip.id)),
		[savedClips, inReel],
	);
	/** As many as "Nowe" counts in "Klipy". */
	const left = useMemo(
		() => library(pool, { watched, saved, inReel }).new.length,
		[pool, watched, saved, inReel],
	);
	const picked = useMemo(() => new Set(unsent.clipIds), [unsent.clipIds]);
	const pickedClips = savedClips.filter((clip) => picked.has(clip.id));

	// Not before the first list: an empty pool would empty the picks.
	useEffect(() => {
		if (latest) {
			draft.keep(
				pool.map((clip) => clip.id),
				saved,
			);
		}
	}, [draft, latest, pool, saved, unsent.clipIds]);

	// A restored clip that the newest list still has among the removed has no place in the pool
	// until a new list. Each is asked for once, so that a failing fetch is not repeated in a loop.
	const askedFor = useRef(new Set<string>());
	useEffect(() => {
		for (const id of askedFor.current) if (removedIds.has(id)) askedFor.current.delete(id);
		const missing = (latest?.removed ?? []).filter(
			({ id }) => !removedIds.has(id) && !askedFor.current.has(id),
		);
		if (missing.length === 0) return;
		for (const { id } of missing) askedFor.current.add(id);
		void watch.current?.fetchOwed();
	}, [latest, removedIds]);

	useEffect(() => {
		if (!notice) return;
		const timer = setTimeout(() => setNotice(null), NOTICE_MS);
		return () => clearTimeout(timer);
	}, [notice]);

	const clearFailure = useCallback(() => setFailure(null), []);
	// Opening or closing a screen leaves a failed attempt behind.
	const [screenCount, setScreenCount] = useState(screens.length);
	if (screenCount !== screens.length) {
		if (screens.length > screenCount) setPasswordChanged(false);
		setScreenCount(screens.length);
		setFailure(null);
	}
	if (passwordChanged && tab !== "profile") setPasswordChanged(false);

	/** Whether this clip, in the preview or in the player, can show the footballer a message. */
	function onScreen(clipId: string) {
		const stack = back.snapshot();
		const top = stack[stack.length - 1];
		// The note's drawer covers the clip, and a sent reel's preview knows nothing of removals.
		if (top) return top.kind === "preview" && !top.readOnly && top.clipId === clipId;
		return tabRef.current === "watch" && watch.current?.shownId() === clipId;
	}

	/** Removes a clip or brings it back. An answer can take long, and may find the clip left. */
	async function setClipRemoved(clipId: string, removed: boolean) {
		setFailure(null);
		setPending((old) => new Set(old).add(clipId));
		const outcome = await removals.set(clipId, removed);
		setPending((old) => {
			const next = new Set(old);
			next.delete(clipId);
			return next;
		});
		if (outcome === "done") return;
		// The server may have done it, and only its answer was lost.
		const fetched = watch.current?.fetchOwed();
		if (outcome === "gone") {
			setGoneClips((old) => new Set(old).add(clipId));
		} else if (onScreen(clipId)) {
			setFailure({ clipId, undo: !removed, kind: outcome });
		} else {
			const what = removed ? "Klip nie został usunięty." : "Klip nie został przywrócony.";
			const why = outcome === "offline" ? "Brak internetu." : "Spróbuj ponownie.";
			const told = { text: `${what} ${why}` };
			setNotice(told);
			// Untrue after all, when the list shows the change.
			if ((await fetched) && removals.snapshot().has(clipId) === removed) {
				setNotice((shown) => (shown === told ? null : shown));
			}
		}
	}

	const removal: Removal = {
		removed: removedIds,
		pending,
		gone: goneClips,
		failure,
		set: (clipId, removed) => void setClipRemoved(clipId, removed),
		clearFailure,
	};

	function makeReel() {
		setGone(false);
		watch.current?.freshen();
		back.open({ kind: "pick" });
	}

	function toLibrary() {
		setTab("library");
		watch.current?.freshen();
	}

	/** The library as the profile's number counts it: every clip, from the top. */
	function toAllClips() {
		setFilter("all");
		libraryScroll.current = 0;
		toLibrary();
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
			// Not a removed one, whose note can still be changed from a sent reel.
			const wanted = text.trim() && !removals.snapshot().has(clipId);
			if (wanted && !marks.snapshot().saved.has(clipId)) marks.tap(clipId, true);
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
						reels={reels}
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
				const clip = known.find((item) => item.id === over.clipId);
				return (
					<ClipPreview
						clip={clip}
						sound={sound}
						saved={saved.has(over.clipId)}
						reels={reels.get(over.clipId)}
						onSave={over.readOnly ? undefined : (on) => marks.tap(over.clipId, on)}
						note={notes.get(over.clipId) ?? ""}
						onNote={(opener) => openNote(over.clipId, opener)}
						covered={covered}
						refresh={refresh}
						onClose={back.close}
						removal={removal}
						onRemove={over.readOnly ? undefined : () => removal.set(over.clipId, true)}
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
			case "password":
				return (
					<ChangePassword
						email={user.email}
						onSending={back.block}
						onChanged={() => {
							setPasswordChanged(true);
							back.close();
						}}
						onRefused={onRefused}
						onBack={back.close}
					/>
				);
			case "sent":
				return (
					<ReelSent
						order={over.order}
						clips={known}
						places={places}
						onRestart={
							left === 0 && pool.length > 0
								? () => {
										watchFrom(pool[0]!.id);
										back.clear();
									}
								: undefined
						}
						onWatch={toWatching}
						onReels={toReels}
					/>
				);
			case "reel": {
				const order =
					(orders.kind === "ready" && orders.orders.find(({ id }) => id === over.order.id)) ||
					over.order;
				const reel = order.reel && !goneReels.includes(order.reel.id) ? order.reel : null;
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
						clips={known}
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
					reels={reels}
					trouble={trouble}
					notes={notes}
					onNote={openNote}
					onList={onList}
					onFailed={setListFailed}
					fresh={fresh}
					total={pool.length}
					left={left}
					onMakeReel={makeReel}
					onSound={setSound}
					onWatched={views.see}
					removedNow={removals.snapshot}
					removal={removal}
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
						reels={reels}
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
						clips={known}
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
					className="absolute inset-0 overflow-y-auto bg-background pt-[env(safe-area-inset-top)] pb-(--above-menu)"
				>
					<Profile
						user={user}
						clips={latest ? pool.length : null}
						saved={latest ? savedClips.length : null}
						sent={orders.kind === "ready" ? orders.orders.length : null}
						onClips={toAllClips}
						onSaved={makeReel}
						onSent={() => setTab("reels")}
						// Only once the screen is gone: a screen reader may not hear what is under one.
						passwordChanged={passwordChanged && screens.length === 0}
						onPassword={() => back.open({ kind: "password" })}
						onLogOut={onLogOut}
					/>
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

			{notice && (
				<p
					role="alert"
					className="pointer-events-none absolute inset-x-4 top-[calc(max(8px,env(safe-area-inset-top))+108px)] z-30 mx-auto w-fit rounded-2xl bg-black/80 px-4 py-2 text-center text-sm text-white"
				>
					{notice.text}
				</p>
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

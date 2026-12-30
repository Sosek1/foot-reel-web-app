// Swiping and playing. Three video elements live as long as the screen does: the clip at index `i`
// always uses element `i % 3`, and no element is ever moved, so a phone keeps its permission for
// sound. Never log a link: anyone who has one can watch the clip.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
	Bookmark,
	Clapperboard,
	LoaderCircle,
	Play,
	SquarePen,
	Trash2,
	Volume2,
	VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { failureText } from "@/lib/clip-removals";
import type { Trouble } from "@/lib/marks";
import {
	afterFailure,
	elementClips,
	endText,
	STALL_LIMIT_MS,
	type Start,
	type WatchableClip,
} from "@/lib/watching";
import { usedText, type ClipReel } from "@/lib/clip-reels";
import { fitVideo } from "@/lib/video-fit";
import { ClipPicture } from "./ClipTile";
import { RemovedClip, type Removal } from "./RemovedClip";
import { Welcome } from "./Welcome";

/** A pause this soon after a start with sound means the phone refused the sound. */
const REFUSED_SOUND_MS = 1000;

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const hiddenButton =
	"sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:left-4 focus-visible:z-30 focus-visible:rounded-lg focus-visible:bg-secondary focus-visible:px-4 focus-visible:py-3 focus-visible:text-sm";

export function Player({
	clips,
	current,
	welcome,
	jump,
	covered,
	hidden,
	restarting,
	onCurrent,
	onBegin,
	onRestart,
	refresh,
	saved,
	reels,
	trouble,
	onSave,
	notes,
	onNote,
	fresh,
	total,
	left,
	onMakeReel,
	onSound,
	onWatched,
	removal,
}: {
	clips: WatchableClip[];
	/** `clips.length` is the end screen. */
	current: number;
	welcome: Start | null;
	jump: number;
	covered: boolean;
	hidden: boolean;
	restarting: boolean;
	onCurrent: (index: number) => void;
	onBegin: () => void;
	onRestart: () => void;
	refresh: () => Promise<WatchableClip[] | null>;
	saved: ReadonlySet<string>;
	/** Clip ID to the reels that hold it. */
	reels: ReadonlyMap<string, ClipReel[]>;
	/** Why a tap on the bookmark is not saved yet. */
	trouble: Trouble;
	onSave: (clipId: string, saved: boolean) => void;
	/** Clip ID to note. */
	notes: ReadonlyMap<string, string>;
	onNote: (clipId: string, opener: HTMLElement) => void;
	/** The saved clips that are not in a reel yet. */
	fresh: WatchableClip[];
	/** The welcome's numbers. */
	total: number;
	left: number;
	onMakeReel: () => void;
	onSound: (on: boolean) => void;
	/** The clip on screen plays with no welcome over it. Called again and again as it does. */
	onWatched: (clipId: string) => void;
	removal: Removal;
}) {
	const count = clips.length;
	const clip = clips[current];
	const id = clip?.id ?? null;
	const note = id === null ? undefined : notes.get(id);
	const places = elementClips(current, count);

	const scroller = useRef<HTMLDivElement>(null);
	const videos = useRef<(HTMLVideoElement | null)[]>([null, null, null]);

	/** Pausing by a tap belongs to one showing of one clip; the next starts by itself. */
	const showing = `${jump}:${current}`;
	const [pause, setPause] = useState<{ showing: string; paused: boolean } | null>(null);
	const paused = pause?.showing === showing ? pause.paused : reducedMotion();
	const [sound, setSound] = useState(false);
	/** A tap has just saved the clip on screen: only then does the bookmark move. */
	const [justSaved, setJustSaved] = useState(false);
	/** Clips that show a message instead. */
	const [broken, setBroken] = useState<ReadonlyMap<string, "failed" | "gone">>(new Map());
	const [reloads, setReloads] = useState(0);
	/** When each clip in the three elements last failed. */
	const failures = useRef(new Map<string, number>());
	const retrying = useRef(new Set<string>());
	const soundStartedAt = useRef(-Infinity);

	useEffect(() => onSound(sound), [sound, onSound]);

	const { removed, clearFailure } = removal;
	const isRemoved = id !== null && removed.has(id);
	// Being removed outranks any failure of the clip.
	const problem =
		id === null || isRemoved ? undefined : removal.gone.has(id) ? "gone" : broken.get(id);
	const shouldPlay = id !== null && !paused && !covered && !hidden && !problem && !isRemoved;
	/** Clips with something else in the place of their video. */
	const unseen = (clipId: string) =>
		broken.has(clipId) || removed.has(clipId) || removal.gone.has(clipId);
	/** The column's buttons that belong to a clip which can still be watched. */
	const offered = id !== null && problem !== "gone" && !isRemoved;
	const usedIn = id === null ? undefined : reels.get(id);
	const ending = endText({
		fresh: fresh.length,
		anySaved: clips.some((item) => saved.has(item.id) && !removed.has(item.id)),
	});

	/** What is true now, for events that arrive later. */
	const welcomed = welcome !== null;
	const now = useRef({ id, showing, current, welcomed, sound, removed, wanted: shouldPlay });
	useLayoutEffect(() => {
		now.current = { id, showing, current, welcomed, sound, removed, wanted: shouldPlay };
	});

	const elementOf = useCallback(
		(clipId: string | null) =>
			videos.current.find((video) => video && video.dataset.clip === clipId) ?? null,
		[],
	);

	const setPaused = useCallback((value: boolean) => {
		now.current.wanted = !value;
		setPause({ showing: now.current.showing, paused: value });
	}, []);

	const muteAll = useCallback((muted: boolean) => {
		for (const video of videos.current) if (video) video.muted = muted;
	}, []);

	const play = useCallback(
		function start(video: HTMLVideoElement) {
			if (!video.muted && video.paused) soundStartedAt.current = performance.now();
			video.play().catch((error: unknown) => {
				// Any other refusal is a quick swipe or a broken file, which have their own handling.
				if ((error as Error).name !== "NotAllowedError") return;
				if (!video.muted) {
					muteAll(true);
					setSound(false);
					start(video);
				} else if (video.dataset.clip === now.current.id) {
					setPaused(true);
				}
			});
		},
		[muteAll, setPaused],
	);

	const reload = useCallback(
		async (clipId: string) => {
			retrying.current.add(clipId);
			// On a dead connection the list does not come either; the clip is then tried with its old link.
			const fetched = await Promise.race([
				refresh(),
				new Promise<null>((resolve) => setTimeout(resolve, STALL_LIMIT_MS, null)),
			]);
			retrying.current.delete(clipId);
			const fresh = fetched?.find((item) => item.id === clipId);
			if (fetched && !fresh) {
				setBroken((old) => new Map(old).set(clipId, "gone"));
				return;
			}
			const video = elementOf(clipId);
			if (!video) return;
			video.src = fresh?.url ?? video.src;
			video.load();
			setReloads((value) => value + 1);
		},
		[elementOf, refresh],
	);

	const fail = useCallback(
		(clipId: string) => {
			if (retrying.current.has(clipId) || now.current.removed.has(clipId)) return;
			const before = failures.current.get(clipId);
			failures.current.set(clipId, Date.now());
			if (afterFailure(before, Date.now()) === "retry") void reload(clipId);
			else setBroken((old) => new Map(old).set(clipId, "failed"));
		},
		[reload],
	);

	// Which clip each element holds. A new link alone never replaces what an element has loaded.
	useLayoutEffect(() => {
		elementClips(current, count).forEach((index, element) => {
			const video = videos.current[element];
			const wanted = index === null ? undefined : clips[index];
			if (!video || video.dataset.clip === wanted?.id) return;
			const old = video.dataset.clip;
			if (old) {
				failures.current.delete(old);
				setBroken((map) => {
					if (!map.has(old)) return map;
					const next = new Map(map);
					next.delete(old);
					return next;
				});
			}
			if (wanted) {
				video.dataset.clip = wanted.id;
				video.src = wanted.url;
			} else {
				delete video.dataset.clip;
				video.removeAttribute("src");
				video.load();
			}
		});
	}, [clips, current, count]);

	// Every clip starts from its beginning.
	useLayoutEffect(() => {
		for (const video of videos.current) {
			if (!video) continue;
			if (video.dataset.clip !== now.current.id) video.pause();
			if (video.currentTime > 0) video.currentTime = 0;
		}
	}, [showing]);

	// Behind a welcome the clip is always muted. When the welcome goes, in any way, the videos follow
	// the sound setting again: it may go without its own button, by a tap on a clip in "Klipy".
	useLayoutEffect(() => {
		muteAll(welcome !== null || !now.current.sound);
	}, [welcome, muteAll]);

	// A list taken in anew gives the clip it starts at another chance, if it had failed.
	useLayoutEffect(() => {
		const { id: clipId, current: index } = now.current;
		if (clipId === null || !failures.current.delete(clipId)) return;
		setBroken((map) => {
			if (!map.has(clipId)) return map;
			const next = new Map(map);
			next.delete(clipId);
			return next;
		});
		const video = elementOf(clipId);
		const url = clips[index]?.url;
		if (!video || !url) return;
		video.src = url;
		video.load();
		// Only a jump is a new chance; a new link or a swipe is not.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [jump, elementOf]);

	// An undone removal forgets an earlier failure of the clip.
	const removedBefore = useRef(removed);
	useLayoutEffect(() => {
		const restored = [...removedBefore.current].filter((clipId) => !removed.has(clipId));
		removedBefore.current = removed;
		if (restored.length === 0) return;
		setBroken((map) => {
			const next = new Map(map);
			for (const clipId of restored) next.delete(clipId);
			return next;
		});
		// A pause from before the removal is over too: the clip plays.
		if (now.current.id !== null && restored.includes(now.current.id)) setPause(null);
		for (const clipId of restored) {
			failures.current.delete(clipId);
			const video = elementOf(clipId);
			if (video?.error) video.load();
		}
	}, [removed, elementOf]);

	// A failed attempt is shown until the next swipe.
	useEffect(() => clearFailure(), [showing, clearFailure]);

	// The focus follows a removal to "Cofnij", and an undo back to the bin.
	const undoButton = useRef<HTMLButtonElement>(null);
	const binButton = useRef<HTMLButtonElement>(null);
	const focused = useRef({ id, isRemoved });
	/** Until the answer is taken in, the button the focus goes to is disabled. */
	const waiting = id !== null && removal.pending.has(id);
	useEffect(() => {
		// Nor can it take the focus while the note's drawer or another tab lies over it.
		if (waiting || covered) return;
		const before = focused.current;
		focused.current = { id, isRemoved };
		if (before.id !== id || before.isRemoved === isRemoved) return;
		(isRemoved ? undoButton : binButton).current?.focus({ preventScroll: true });
	}, [id, isRemoved, waiting, covered]);

	useEffect(() => {
		const video = elementOf(id);
		if (!video || id === null) return;
		if (!shouldPlay) video.pause();
		else if (video.error) fail(id);
		else play(video);
	}, [id, showing, shouldPlay, reloads, elementOf, fail, play]);

	// A clip that should play and neither moves nor downloads has failed too.
	useEffect(() => {
		if (!shouldPlay || id === null) return;
		let seen = "";
		let since = Date.now();
		const timer = setInterval(() => {
			const video = elementOf(id);
			if (!video) return;
			const { buffered } = video;
			const progress = `${video.currentTime}:${buffered.length ? buffered.end(buffered.length - 1) : 0}`;
			if (progress !== seen || retrying.current.has(id)) {
				seen = progress;
				since = Date.now();
			} else if (Date.now() - since >= STALL_LIMIT_MS) {
				since = Date.now();
				fail(id);
			}
		}, 500);
		return () => clearInterval(timer);
	}, [id, shouldPlay, reloads, elementOf, fail]);

	useLayoutEffect(() => {
		const box = scroller.current;
		if (box) box.scrollTop = now.current.current * box.clientHeight;
	}, [jump]);

	// Turning the phone changes the height of every place.
	useEffect(() => {
		const box = scroller.current;
		if (!box) return;
		const observer = new ResizeObserver(() => {
			box.scrollTop = now.current.current * box.clientHeight;
			for (const video of videos.current) if (video) fitVideo(video);
		});
		observer.observe(box);
		return () => observer.disconnect();
	}, []);

	function scrolled() {
		const box = scroller.current;
		if (!box || box.clientHeight === 0) return;
		// More than half of the screen makes a clip current.
		const index = Math.max(0, Math.min(count, Math.round(box.scrollTop / box.clientHeight)));
		if (index !== now.current.current) {
			now.current.current = index;
			setPause(null);
			setJustSaved(false);
			onCurrent(index);
		}
	}

	function go(index: number) {
		const box = scroller.current;
		box?.scrollTo({
			top: index * box.clientHeight,
			behavior: reducedMotion() ? "instant" : "smooth",
		});
	}

	// The handlers below call `play` themselves: a phone allows sound only from the tap.
	function toggle() {
		const video = elementOf(id);
		if (!video || problem || isRemoved) return;
		if (video.paused) {
			setPaused(false);
			play(video);
		} else {
			setPaused(true);
			video.pause();
		}
	}

	function toggleSound() {
		const video = elementOf(id);
		if (!sound && video && !video.paused) soundStartedAt.current = performance.now();
		muteAll(sound);
		setSound(!sound);
	}

	function begin() {
		const video = elementOf(id);
		muteAll(!sound);
		if (video && !isRemoved) {
			if (!video.muted) soundStartedAt.current = performance.now();
			setPaused(false);
			play(video);
		}
		onBegin();
	}

	/** A pause we did not ask for: the phone's. */
	function pausedByPhone(video: HTMLVideoElement) {
		if (video.dataset.clip !== now.current.id || !video.paused || !now.current.wanted) return;
		// A call, headphones or a hidden page; a file that broke is handled as a failure.
		if (document.visibilityState === "hidden" || video.error) return;
		if (!video.muted && performance.now() - soundStartedAt.current < REFUSED_SOUND_MS) {
			muteAll(true);
			setSound(false);
			play(video);
		} else {
			setPaused(true);
		}
	}

	return (
		<div className="relative isolate h-full bg-black text-white">
			<div
				ref={scroller}
				tabIndex={-1}
				inert={welcome !== null}
				onScroll={scrolled}
				onClick={toggle}
				className="relative h-full snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]"
			>
				{/* Inside the scrolled area, so that a swipe which starts on a button moves the clips
				    too; sticky, so that it does not move with them. */}
				{current < count && (
					<div className="sticky top-0 z-10 h-0">
						<div
							aria-hidden
							className="pointer-events-none absolute inset-x-0 top-0 h-dvh bg-[linear-gradient(to_bottom,rgba(0,0,0,.55),rgba(0,0,0,.32)_64px,transparent_150px),linear-gradient(to_top,rgba(0,0,0,.6),rgba(0,0,0,.4)_130px,transparent_280px)]"
						/>
						{!welcome && fresh.length > 0 && (
							<button
								type="button"
								onClick={(event) => {
									event.stopPropagation();
									onMakeReel();
								}}
								// Above the buttons, which reach up to it on a phone held sideways.
								className="absolute inset-x-5 top-[max(8px,env(safe-area-inset-top))] z-10 motion-safe:animate-slide-in flex h-13 items-center gap-2.5 rounded-full bg-card/82 pr-1.5 pl-2.5 text-foreground shadow-[inset_0_0_0_1px_var(--border),0_6px_24px_rgba(0,0,0,.35)] backdrop-blur-xl backdrop-saturate-150"
							>
								<span aria-hidden className="flex pl-2">
									{fresh.slice(-3).map((item) => (
										<span
											key={item.id}
											className="-ml-2 size-8.5 overflow-hidden rounded-full bg-muted shadow-[0_0_0_2px_var(--card)]"
										>
											<ClipPicture src={item.picture} label="" />
										</span>
									))}
								</span>
								<span className="flex-1 text-left text-sm font-medium tabular-nums">
									Zapisane: {fresh.length}
								</span>
								<span className="flex h-9.5 items-center rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground">
									Zrób rolkę
								</span>
							</button>
						)}
						{!welcome && offered && id !== null && (usedIn || note) && (
							<div className="pointer-events-none absolute top-[calc(100dvh-var(--above-menu)-12px)] right-20 left-4 flex -translate-y-full flex-col items-start gap-1.5 text-sm text-white [text-shadow:0_1px_2px_rgba(0,0,0,.6)]">
								{usedIn && (
									<p className="flex items-center gap-1.5 font-medium">
										<Clapperboard aria-hidden className="size-4.5 drop-shadow-md" />
										{usedText(usedIn)}
									</p>
								)}
								{note && (
									<button
										type="button"
										onClick={(event) => {
											event.stopPropagation();
											onNote(id, event.currentTarget);
										}}
										className="pointer-events-auto text-left"
									>
										<span className="sr-only">Zmień notatkę: </span>
										<span className="line-clamp-3 text-pretty wrap-anywhere">{note}</span>
									</button>
								)}
							</div>
						)}
						{!welcome && (
							<div
								className="absolute top-[calc(100dvh-var(--above-menu))] right-2 flex -translate-y-full flex-col items-center gap-2"
								onClick={(event) => event.stopPropagation()}
							>
								{offered && id !== null && (
									<button
										ref={binButton}
										type="button"
										aria-label="Usuń klip"
										disabled={removal.pending.has(id)}
										onClick={() => removal.set(id, true)}
										className="flex size-12 items-center justify-center rounded-full drop-shadow-md"
									>
										{removal.pending.has(id) ? (
											<LoaderCircle aria-hidden className="size-7 animate-spin" />
										) : (
											<Trash2 aria-hidden className="size-7" />
										)}
									</button>
								)}
								{offered && id !== null && (
									<button
										type="button"
										aria-label={note ? "Zmień notatkę" : "Dodaj notatkę"}
										onClick={(event) => onNote(id, event.currentTarget)}
										className="flex size-12 items-center justify-center rounded-full drop-shadow-md"
									>
										<SquarePen aria-hidden className="size-7" />
									</button>
								)}
								{offered && id !== null && (
									<button
										type="button"
										aria-label="Zapisz klip"
										aria-pressed={saved.has(id)}
										onClick={() => {
											setJustSaved(!saved.has(id));
											onSave(id, !saved.has(id));
										}}
										className="flex size-12 items-center justify-center rounded-full drop-shadow-md"
									>
										<Bookmark
											aria-hidden
											onAnimationEnd={() => setJustSaved(false)}
											className={`size-7.5 ${saved.has(id) ? "fill-saved text-saved" : ""} ${
												justSaved && saved.has(id) ? "motion-safe:animate-pop" : ""
											}`}
										/>
									</button>
								)}
								<button
									type="button"
									aria-label="Dźwięk"
									aria-pressed={sound}
									onClick={toggleSound}
									className="flex size-12 items-center justify-center rounded-full drop-shadow-md"
								>
									{sound ? (
										<Volume2 aria-hidden className="size-7" />
									) : (
										<VolumeX aria-hidden className="size-7" />
									)}
								</button>
							</div>
						)}
					</div>
				)}
				{clips.map((item, index) => (
					<div
						key={item.id}
						aria-hidden={index !== current}
						className="flex h-full snap-start snap-always items-center justify-center"
					>
						{!unseen(item.id) && Math.abs(index - current) <= 1 && (
							<LoaderCircle aria-hidden className="size-8 animate-spin text-white/70" />
						)}
					</div>
				))}
				<div
					inert={current !== count}
					className="flex h-full snap-start snap-always flex-col bg-background text-foreground"
				>
					<div className="flex flex-1 flex-col justify-center gap-5 p-4 text-center">
						{fresh.length > 0 && (
							<div aria-hidden className="grid grid-cols-4 gap-0.5 overflow-hidden rounded-lg">
								{fresh.slice(0, 4).map((item, index) => (
									<span key={item.id} className="relative h-33 overflow-hidden bg-muted">
										<ClipPicture src={item.picture} label="" />
										{index === 3 && fresh.length > 4 && (
											<span className="absolute inset-0 flex items-center justify-center bg-black/55 text-lg font-semibold text-white tabular-nums">
												+{fresh.length - 3}
											</span>
										)}
									</span>
								))}
							</div>
						)}
						<div className="flex flex-col gap-1">
							<h1 className="text-xl font-semibold tracking-tight">{ending.title}</h1>
							<p className="text-sm text-pretty text-muted-foreground">{ending.text}</p>
						</div>
					</div>
					<div className="flex flex-col gap-1 px-4 pb-(--above-menu)">
						{fresh.length > 0 && (
							<Button
								className="h-12 w-full"
								onClick={(event) => {
									event.stopPropagation();
									onMakeReel();
								}}
							>
								Zrób rolkę
							</Button>
						)}
						<Button
							variant={fresh.length > 0 ? "ghost" : "default"}
							className="h-12 w-full"
							disabled={restarting}
							onClick={(event) => {
								event.stopPropagation();
								onRestart();
							}}
						>
							Obejrzyj od początku
						</Button>
					</div>
				</div>
				{places.map((index, element) => (
					<video
						key={element}
						ref={(video) => {
							videos.current[element] = video;
							if (video && !video.dataset.ready) {
								// Set on the element: React does not keep `muted` true to the prop.
								video.muted = true;
								video.dataset.ready = "true";
							}
						}}
						aria-hidden={index !== current}
						aria-label={index === null ? undefined : `Klip ${index + 1} z ${count}`}
						playsInline
						loop
						preload="auto"
						onError={(event) => {
							const own = event.currentTarget.dataset.clip;
							if (own && own === now.current.id) fail(own);
						}}
						onLoadedMetadata={(event) => fitVideo(event.currentTarget)}
						// A new clip in the element: whole until its size is known.
						onEmptied={(event) => fitVideo(event.currentTarget)}
						onPlaying={(event) => {
							const own = event.currentTarget.dataset.clip;
							if (own === now.current.id && !event.currentTarget.paused) setPaused(false);
						}}
						onPause={(event) => pausedByPhone(event.currentTarget)}
						// Not `onPlaying`: the clip already plays, muted, behind the welcome.
						onTimeUpdate={({ currentTarget: video }) => {
							const { id: shown, welcomed, wanted } = now.current;
							const own = video.dataset.clip;
							if (own && own === shown && !welcomed && wanted && video.currentTime > 0) {
								onWatched(own);
							}
						}}
						className="pointer-events-none absolute left-0 size-full object-contain"
						style={{
							top: `${(index ?? 0) * 100}%`,
							visibility:
								index === null || unseen(clips[index]?.id ?? "") ? "hidden" : "visible",
						}}
					/>
				))}
			</div>

			{!welcome && trouble && (
				<p
					role="status"
					className={`pointer-events-none absolute inset-x-4 z-20 mx-auto w-fit rounded-full bg-black/70 px-3 py-1.5 text-center text-sm ${
						// Below the bar, when there is one.
						fresh.length > 0 && current < count
							? "top-[calc(max(8px,env(safe-area-inset-top))+60px)]"
							: "top-[max(12px,env(safe-area-inset-top))]"
					}`}
				>
					{trouble === "offline"
						? "Zapiszemy, gdy wróci internet"
						: "Jeszcze nie zapisano. Spróbujemy ponownie."}
				</p>
			)}

			{!welcome && clip && paused && !problem && !isRemoved && (
				<div aria-hidden className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
					<Play data-testid="play-sign" className="size-16 fill-current text-white/75" />
				</div>
			)}

			{!welcome && clip && isRemoved && (
				<RemovedClip
					clipId={clip.id}
					inReel={reels.has(clip.id)}
					removal={removal}
					undoRef={undoButton}
				/>
			)}

			{!welcome && !isRemoved && removal.failure?.clipId === id && !removal.failure?.undo && (
				<p
					role="alert"
					className={`pointer-events-none absolute inset-x-6 top-1/2 z-20 mx-auto w-fit rounded-2xl bg-black/75 px-4 py-2 text-center text-sm ${
						// Below the clip's own message, when there is one.
						problem ? "translate-y-12" : "-translate-y-1/2"
					}`}
				>
					{removal.failure && failureText(removal.failure)}
				</p>
			)}

			{!welcome && clip && problem && (
				<div
					role="alert"
					className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-1 px-12 text-center"
				>
					{problem === "gone" ? (
						<span className="text-base font-medium">Tego klipu już nie ma.</span>
					) : (
						<>
							<span className="text-base font-medium">Nie udało się odtworzyć klipu</span>
							<Button
								variant="ghost"
								className="pointer-events-auto h-11 text-white/75"
								onClick={() => {
									setBroken((map) => {
										const next = new Map(map);
										next.delete(clip.id);
										return next;
									});
									failures.current.set(clip.id, Date.now());
									setPaused(false);
									void reload(clip.id);
								}}
							>
								Spróbuj ponownie
							</Button>
						</>
					)}
				</div>
			)}

			{!welcome && (
				<>
					{current > 0 && (
						<button type="button" className={`${hiddenButton} top-4`} onClick={() => go(current - 1)}>
							Poprzedni klip
						</button>
					)}
					{current < count && (
						<>
							<button type="button" className={`${hiddenButton} top-20`} onClick={() => go(current + 1)}>
								Następny klip
							</button>
							<button type="button" className={`${hiddenButton} top-36`} onClick={toggle}>
								{paused ? "Odtwórz" : "Zatrzymaj"}
							</button>
						</>
					)}
				</>
			)}

			{welcome && (
				<Welcome
					start={welcome}
					total={total}
					left={left}
					saved={fresh.length}
					onBegin={begin}
					onMakeReel={onMakeReel}
				/>
			)}
		</div>
	);
}

// One saved clip on the full screen. Never log its link.
import { useCallback, useEffect, useRef, useState } from "react";
import { Bookmark, Clapperboard, LoaderCircle, Play, SquarePen, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { failureText } from "@/lib/clip-removals";
import { usedText, type ClipReel } from "@/lib/clip-reels";
import { fitVideo } from "@/lib/video-fit";
import type { WatchableClip } from "@/lib/watching";
import { RemovedClip, type Removal } from "./RemovedClip";

export function ClipPreview({
	clip: listed,
	sound,
	saved,
	reels,
	onSave,
	note,
	onNote,
	covered,
	refresh,
	onClose,
	removal,
	onRemove,
}: {
	removal: Removal;
	/** Missing where a clip cannot be removed: from a sent reel, which plays a removed one too. */
	onRemove?: () => void;
	/** Undefined once it is no longer there at all. */
	clip: WatchableClip | undefined;
	/** Whether sound is on in the player. */
	sound: boolean;
	saved: boolean;
	/** The reels that hold the clip, or undefined when it is in none. */
	reels: ClipReel[] | undefined;
	/** Missing where saving cannot be changed. */
	onSave?: (saved: boolean) => void;
	/** The clip's note, empty when there is none. */
	note: string;
	onNote: (opener: HTMLElement) => void;
	/** The note's drawer lies over the clip. */
	covered: boolean;
	/** Fetches the list with new links. */
	refresh: () => Promise<WatchableClip[] | null>;
	onClose: () => void;
}) {
	// The server's answer to a removal may know that the clip is gone before the list does.
	const clip = listed && removal.gone.has(listed.id) ? undefined : listed;
	const id = clip?.id;
	const video = useRef<HTMLVideoElement>(null);
	const close = useRef<HTMLButtonElement>(null);
	const [paused, setPaused] = useState(false);
	/** A tap has just saved the clip: only then does the bookmark move. */
	const [justSaved, setJustSaved] = useState(false);
	/** Its own link: a newer one alone never stops a clip that plays. The number makes a new element. */
	const [source, setSource] = useState({ url: clip?.url, load: 0 });
	const [failed, setFailed] = useState(false);
	/** New links are fetched once by itself; after that the footballer asks. */
	const retried = useRef(false);
	/** The footballer's own pause, which outlasts the drawer. */
	const stopped = useRef(false);
	const removed = Boolean(onRemove) && id !== undefined && removal.removed.has(id);
	const waiting = id !== undefined && removal.pending.has(id);

	// An undo brings a new video, which starts without the earlier failure.
	const [wasRemoved, setWasRemoved] = useState(removed);
	if (wasRemoved !== removed) {
		setWasRemoved(removed);
		setFailed(false);
	}

	// The focus follows a removal to "Cofnij", and an undo back to the bin.
	const undoButton = useRef<HTMLButtonElement>(null);
	const binButton = useRef<HTMLButtonElement>(null);
	const focused = useRef(removed);
	useEffect(() => {
		// Until the answer is taken in, the button the focus goes to is disabled.
		// Nor can it take the focus while the note's drawer lies over it.
		if (waiting || covered || focused.current === removed) return;
		focused.current = removed;
		(removed ? undoButton : binButton).current?.focus();
	}, [removed, waiting, covered]);

	const again = useCallback(async () => {
		setFailed(false);
		const url = (await refresh())?.find((item) => item.id === id)?.url;
		if (url) setSource((old) => ({ url, load: old.load + 1 }));
		else setFailed(true);
	}, [id, refresh]);

	useEffect(() => close.current?.focus(), []);

	// The video is made anew with each link and after an undo, and its box changes with the phone.
	useEffect(() => {
		const element = video.current;
		if (!element) return;
		const observer = new ResizeObserver(() => fitVideo(element));
		observer.observe(element);
		return () => observer.disconnect();
	}, [source, removed, id]);

	useEffect(() => {
		if (removed) {
			stopped.current = false;
			retried.current = false;
		}
		const element = video.current;
		if (!element) return;
		element.muted = !sound;
		if (covered) {
			element.pause();
			return;
		}
		if (stopped.current) return;
		element.play().catch((error: unknown) => {
			if ((error as Error).name !== "NotAllowedError") return;
			element.muted = true;
			element.play().catch(() => setPaused(true));
		});
	}, [sound, source, covered, removed]);

	function toggle() {
		const element = video.current;
		if (!element) return;
		stopped.current = !element.paused;
		if (element.paused) void element.play().catch(() => {});
		else element.pause();
	}

	return (
		<div
			role="dialog"
			aria-modal="true"
			aria-label="Podgląd klipu"
			className="absolute inset-0 z-10 bg-black text-white"
		>
			{clip && !removed && (
				<video
					key={source.load}
					ref={video}
					src={source.url}
					playsInline
					loop
					preload="auto"
					onClick={toggle}
					onLoadedMetadata={(event) => fitVideo(event.currentTarget)}
					onPlaying={() => setPaused(false)}
					onPause={() => setPaused(true)}
					onError={() => {
						if (retried.current) setFailed(true);
						else {
							retried.current = true;
							void again();
						}
					}}
					className="size-full object-contain"
				/>
			)}
			{clip && !removed && (
				<div
					aria-hidden
					className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,0,0,.55),rgba(0,0,0,.32)_64px,transparent_150px),linear-gradient(to_top,rgba(0,0,0,.6),rgba(0,0,0,.4)_130px,transparent_280px)]"
				/>
			)}
			{removed && clip && (
				<RemovedClip clipId={clip.id} inReel={reels !== undefined} removal={removal} undoRef={undoButton} />
			)}
			{!removed && (!clip || failed) && (
				<div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-6 text-center">
					<p role="alert" className="text-base font-medium">
						{clip ? "Nie udało się odtworzyć klipu" : "Tego klipu już nie ma"}
					</p>
					{clip && (
						<Button variant="ghost" className="h-11 text-white/75" onClick={() => void again()}>
							Spróbuj ponownie
						</Button>
					)}
				</div>
			)}
			{clip && !removed && removal.failure?.clipId === id && !removal.failure?.undo && (
				<p
					role="alert"
					className={`pointer-events-none absolute inset-x-6 top-1/2 z-20 mx-auto w-fit rounded-2xl bg-black/75 px-4 py-2 text-center text-sm ${
						// Below the clip's own message, when there is one.
						failed ? "translate-y-12" : "-translate-y-1/2"
					}`}
				>
					{removal.failure && failureText(removal.failure)}
				</p>
			)}
			{clip && !removed && paused && !failed && !covered && (
				<div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
					<Play className="size-16 fill-current text-white/75" />
				</div>
			)}
			<button
				ref={close}
				type="button"
				aria-label="Zamknij"
				onClick={onClose}
				className="absolute top-[max(4px,env(safe-area-inset-top))] left-1 flex size-12 items-center justify-center rounded-full drop-shadow-md"
			>
				<X aria-hidden className="size-6.5" />
			</button>
			{clip && !removed && ((onSave && reels) || note) && (
				<div className="pointer-events-none absolute right-20 bottom-[calc(max(16px,env(safe-area-inset-bottom))+12px)] left-4 flex flex-col items-start gap-1.5 text-sm [text-shadow:0_1px_2px_rgba(0,0,0,.6)]">
					{/* Opened from a sent reel, where saving cannot change, it says nothing of reels. */}
					{onSave && reels && (
						<p className="flex items-center gap-1.5 font-medium">
							<Clapperboard aria-hidden className="size-4.5 drop-shadow-md" />
							{usedText(reels)}
						</p>
					)}
					{note && (
						<button
							type="button"
							onClick={(event) => onNote(event.currentTarget)}
							className="pointer-events-auto text-left"
						>
							<span className="sr-only">Zmień notatkę: </span>
							<span className="line-clamp-3 text-pretty wrap-anywhere">{note}</span>
						</button>
					)}
				</div>
			)}
			<div
				hidden={removed}
				className={`absolute right-2 bottom-[max(16px,env(safe-area-inset-bottom))] flex-col items-end gap-2 ${removed ? "" : "flex"}`}
			>
				{clip && onRemove && (
					<button
						ref={binButton}
						type="button"
						aria-label="Usuń klip"
						disabled={waiting}
						onClick={onRemove}
						className="flex size-12 items-center justify-center rounded-full drop-shadow-md"
					>
						{waiting ? (
							<LoaderCircle aria-hidden className="size-7 animate-spin" />
						) : (
							<Trash2 aria-hidden className="size-7" />
						)}
					</button>
				)}
				{clip && (
					<button
						type="button"
						aria-label={note ? "Zmień notatkę" : "Dodaj notatkę"}
						onClick={(event) => onNote(event.currentTarget)}
						className="flex size-12 items-center justify-center rounded-full drop-shadow-md"
					>
						<SquarePen aria-hidden className="size-7" />
					</button>
				)}
				{clip && onSave && (
					<button
						type="button"
						aria-label="Zapisz klip"
						aria-pressed={saved}
						onClick={() => {
							setJustSaved(!saved);
							onSave(!saved);
						}}
						className="flex size-12 items-center justify-center rounded-full drop-shadow-md"
					>
						<Bookmark
							aria-hidden
							onAnimationEnd={() => setJustSaved(false)}
							className={`size-7.5 ${saved ? "fill-saved text-saved" : ""} ${
								justSaved && saved ? "motion-safe:animate-pop" : ""
							}`}
						/>
					</button>
				)}
			</div>
		</div>
	);
}

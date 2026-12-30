// One saved clip on the full screen. Never log its link.
import { useCallback, useEffect, useRef, useState } from "react";
import { Bookmark, LoaderCircle, Play, SquarePen, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { failureText } from "@/lib/clip-removals";
import type { WatchableClip } from "@/lib/watching";
import { InReelBadge } from "./ClipTile";
import { RemovedClip, type Removal } from "./RemovedClip";

export function ClipPreview({
	clip: listed,
	sound,
	saved,
	inReel,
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
	inReel: boolean;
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
			{removed && clip && (
				<RemovedClip clipId={clip.id} inReel={inReel} removal={removal} undoRef={undoButton} />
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
				className="absolute top-[max(8px,env(safe-area-inset-top))] left-2 flex size-12 items-center justify-center rounded-full bg-black/40"
			>
				<X aria-hidden className="size-7" />
			</button>
			{clip && !removed && note && (
				<button
					type="button"
					onClick={(event) => onNote(event.currentTarget)}
					className="absolute right-22 bottom-[max(16px,env(safe-area-inset-bottom))] left-4 text-left text-sm [text-shadow:0_1px_2px_rgba(0,0,0,.6)]"
				>
					<span className="sr-only">Zmień notatkę: </span>
					<span className="line-clamp-3 text-pretty wrap-anywhere">{note}</span>
				</button>
			)}
			<div
				hidden={removed}
				className={`absolute right-2 bottom-[max(16px,env(safe-area-inset-bottom))] flex-col items-end gap-2 ${removed ? "" : "flex"}`}
			>
				{inReel && <InReelBadge />}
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
						onClick={() => onSave(!saved)}
						className="flex size-12 items-center justify-center rounded-full drop-shadow-md"
					>
						<Bookmark aria-hidden className={`size-7 ${saved ? "fill-saved text-saved" : ""}`} />
					</button>
				)}
			</div>
		</div>
	);
}

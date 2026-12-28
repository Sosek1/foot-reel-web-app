// One saved clip on the full screen. Never log its link.
import { useCallback, useEffect, useRef, useState } from "react";
import { Bookmark, Play, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { WatchableClip } from "@/lib/watching";
import { InReelBadge } from "./ClipTile";

export function ClipPreview({
	clip,
	sound,
	saved,
	inReel,
	onSave,
	refresh,
	onClose,
}: {
	/** Undefined once it is no longer in the pool. */
	clip: WatchableClip | undefined;
	/** Whether sound is on in the player. */
	sound: boolean;
	saved: boolean;
	inReel: boolean;
	/** Missing where saving cannot be changed. */
	onSave?: (saved: boolean) => void;
	/** Fetches the list with new links. */
	refresh: () => Promise<WatchableClip[] | null>;
	onClose: () => void;
}) {
	const video = useRef<HTMLVideoElement>(null);
	const close = useRef<HTMLButtonElement>(null);
	const [paused, setPaused] = useState(false);
	/** Its own link: a newer one alone never stops a clip that plays. The number makes a new element. */
	const [source, setSource] = useState({ url: clip?.url, load: 0 });
	const [failed, setFailed] = useState(false);
	/** New links are fetched once by itself; after that the footballer asks. */
	const retried = useRef(false);
	const id = clip?.id;

	const again = useCallback(async () => {
		setFailed(false);
		const url = (await refresh())?.find((item) => item.id === id)?.url;
		if (url) setSource((old) => ({ url, load: old.load + 1 }));
		else setFailed(true);
	}, [id, refresh]);

	useEffect(() => close.current?.focus(), []);

	useEffect(() => {
		const element = video.current;
		if (!element) return;
		element.muted = !sound;
		element.play().catch((error: unknown) => {
			if ((error as Error).name !== "NotAllowedError") return;
			element.muted = true;
			element.play().catch(() => setPaused(true));
		});
	}, [sound, source]);

	function toggle() {
		const element = video.current;
		if (!element) return;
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
			{clip && (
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
			{(!clip || failed) && (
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
			{clip && paused && !failed && (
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
			<div className="absolute right-2 bottom-[max(16px,env(safe-area-inset-bottom))] flex flex-col items-end gap-2">
				{inReel && <InReelBadge />}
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

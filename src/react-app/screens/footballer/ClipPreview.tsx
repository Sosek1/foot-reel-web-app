// One saved clip on the full screen. Never log its link.
import { useEffect, useRef, useState } from "react";
import { Bookmark, Play, X } from "lucide-react";
import type { WatchableClip } from "@/lib/watching";
import { InReelBadge } from "./ClipTile";

export function ClipPreview({
	clip,
	sound,
	saved,
	inReel,
	onSave,
	onClose,
}: {
	clip: WatchableClip;
	/** Whether sound is on in the player. */
	sound: boolean;
	saved: boolean;
	inReel: boolean;
	/** Missing where saving cannot be changed. */
	onSave?: (saved: boolean) => void;
	onClose: () => void;
}) {
	const video = useRef<HTMLVideoElement>(null);
	const close = useRef<HTMLButtonElement>(null);
	const [paused, setPaused] = useState(false);

	useEffect(() => {
		close.current?.focus();
		const element = video.current;
		if (!element) return;
		element.muted = !sound;
		element.play().catch((error: unknown) => {
			if ((error as Error).name !== "NotAllowedError") return;
			element.muted = true;
			element.play().catch(() => setPaused(true));
		});
	}, [sound]);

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
			<video
				ref={video}
				src={clip.url}
				playsInline
				loop
				preload="auto"
				onClick={toggle}
				onPlaying={() => setPaused(false)}
				onPause={() => setPaused(true)}
				className="size-full object-contain"
			/>
			{paused && (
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
				{onSave && (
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

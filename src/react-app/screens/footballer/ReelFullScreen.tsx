// The reel on the full screen, from its beginning. A tap pauses and goes on.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { LoaderCircle, Play, Volume2, VolumeX, X } from "lucide-react";
import { usePageHidden } from "@/lib/use-page";
import { useReelVideo } from "@/lib/use-reel-video";
import { ReelFailed } from "./ReelPlayer";

export function ReelFullScreen({
	linkPath,
	url,
	sound,
	onSound,
	onGone,
	onRefused,
	onClose,
}: {
	/** Where a new link is asked for. */
	linkPath: string;
	/** The link the order already has: asking for one now could cost the start with sound. */
	url: string;
	sound: boolean;
	onSound: (on: boolean) => void;
	onGone: () => void;
	/** As `useReelVideo` takes it. */
	onRefused: (status: 401 | 403, asked: boolean) => boolean;
	onClose: () => void;
}) {
	const video = useRef<HTMLVideoElement>(null);
	const close = useRef<HTMLButtonElement>(null);
	const hidden = usePageHidden();
	const [paused, setPaused] = useState(false);
	const [playing, setPlaying] = useState(false);
	const wanted = !paused && !hidden;
	const { source, problem, fail, retry } = useReelVideo({
		linkPath,
		initialUrl: url,
		video,
		shouldPlay: wanted,
		onGone,
		onRefused,
	});

	const play = useCallback(
		function start(element: HTMLVideoElement) {
			element.play().catch((error: unknown) => {
				if ((error as Error).name !== "NotAllowedError") return;
				if (!element.muted) {
					element.muted = true;
					onSound(false);
					start(element);
				} else setPaused(true);
			});
		},
		[onSound],
	);

	useEffect(() => close.current?.focus(), []);

	// Before the screen is painted, while the tap that opened it still counts.
	useLayoutEffect(() => {
		const element = video.current;
		if (!element) return;
		element.muted = !sound;
		if (wanted) play(element);
		else element.pause();
	}, [wanted, sound, source, play]);

	return (
		<div
			role="dialog"
			aria-modal="true"
			aria-label="Rolka na pełnym ekranie"
			className="absolute inset-0 z-10 bg-black text-white"
		>
			{problem !== "gone" && (
				<video
					key={source.load}
					ref={video}
					src={source.url}
					playsInline
					loop
					preload="auto"
					onClick={() => setPaused(!paused)}
					onPlaying={() => {
						setPlaying(true);
						setPaused(false);
					}}
					onWaiting={() => setPlaying(false)}
					onPause={(event) => {
						const element = event.currentTarget;
						if (wanted && document.visibilityState === "visible" && !element.error) {
							if (element.paused) setPaused(true);
						}
					}}
					onError={fail}
					className="size-full object-contain"
				/>
			)}
			{!problem && (paused || !playing) && (
				<div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
					{paused ? (
						<Play data-testid="play-sign" className="size-16 fill-current text-white/75" />
					) : (
						<LoaderCircle className="size-8 animate-spin text-white/70" />
					)}
				</div>
			)}
			{problem === "failed" && <ReelFailed onRetry={retry} />}
			{problem === "gone" && (
				<div className="absolute inset-0 flex items-center justify-center p-6 text-center">
					<p role="alert" className="text-base font-medium">
						Tej rolki już nie ma
					</p>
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
			{!problem && (
				<button
					type="button"
					aria-label={sound ? "Wyłącz dźwięk" : "Włącz dźwięk"}
					aria-pressed={sound}
					onClick={() => {
						const element = video.current;
						if (element) element.muted = sound;
						onSound(!sound);
					}}
					className="absolute right-3 bottom-[max(16px,env(safe-area-inset-bottom))] flex size-12 items-center justify-center drop-shadow-md"
				>
					{sound ? <Volume2 aria-hidden className="size-6" /> : <VolumeX aria-hidden className="size-6" />}
				</button>
			)}
		</div>
	);
}

// The finished reel inside its order: muted and repeating, and a tap away from the full screen.
import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, Play, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { reducedMotion, usePageHidden } from "@/lib/use-page";
import { useReelVideo } from "@/lib/use-reel-video";
import { ClipPicture } from "./ClipTile";

export const frameClass =
	"relative mx-auto aspect-9/16 h-[min(54dvh,480px)] shrink-0 overflow-hidden rounded-xl bg-card";

export function ReelPlayer({
	linkPath,
	frame = frameClass,
	picture,
	sound,
	onSound,
	covered,
	onOpen,
	onGone,
	onRefused,
}: {
	/** Where the reel's link is asked for. */
	linkPath: string;
	/** The classes of the frame, which give it its size. */
	frame?: string;
	/** May not be there. */
	picture: string;
	sound: boolean;
	onSound: (on: boolean) => void;
	/** Another screen lies over this one. */
	covered: boolean;
	onOpen: (url: string) => void;
	onGone: () => void;
	/** As `useReelVideo` takes it. */
	onRefused: (status: 401 | 403, asked: boolean) => boolean;
}) {
	const video = useRef<HTMLVideoElement>(null);
	const hidden = usePageHidden();
	const [still] = useState(reducedMotion);
	const away = covered || hidden;
	const wanted = !still && !away;
	const [playing, setPlaying] = useState(false);
	/** The phone refused a start or paused by itself. Forgotten when the screen comes back. */
	const [stopped, setStopped] = useState(false);
	const [wasAway, setWasAway] = useState(away);
	if (wasAway !== away) {
		setWasAway(away);
		if (!away) setStopped(false);
	}

	const { source, problem, fail, retry } = useReelVideo({
		linkPath,
		video,
		shouldPlay: wanted && !stopped,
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
				} else setStopped(true);
			});
		},
		[onSound],
	);

	useEffect(() => {
		const element = video.current;
		if (!element) return;
		element.muted = !sound;
		if (wanted) play(element);
		else element.pause();
	}, [wanted, sound, source, play]);

	const stands = still || stopped;

	return (
		<div className={frame}>
			<span aria-hidden className="absolute inset-0">
				<ClipPicture src={picture} label="" />
			</span>
			{source.url && !problem && (
				<video
					key={source.load}
					ref={video}
					src={source.url}
					playsInline
					loop
					preload="auto"
					onPlaying={() => {
						setPlaying(true);
						setStopped(false);
					}}
					onWaiting={() => setPlaying(false)}
					onPause={(event) => {
						setPlaying(false);
						const element = event.currentTarget;
						// A pause we did not ask for: the phone's.
						if (wanted && document.visibilityState === "visible" && !element.error) {
							if (element.paused) setStopped(true);
						}
					}}
					onError={fail}
					className="absolute inset-0 size-full object-contain"
				/>
			)}
			{!problem && (
				<button
					type="button"
					aria-label="Obejrzyj rolkę na pełnym ekranie"
					onClick={() => source.url && onOpen(source.url)}
					className="absolute inset-0 flex items-center justify-center"
				>
					{stands ? (
						<Play data-testid="play-sign" aria-hidden className="size-16 fill-current text-white/75" />
					) : (
						!playing && <LoaderCircle aria-hidden className="size-8 animate-spin text-white/70" />
					)}
				</button>
			)}
			{problem === "failed" && <ReelFailed onRetry={retry} />}
			{!problem && (
				<button
					type="button"
					aria-label={sound ? "Wyłącz dźwięk" : "Włącz dźwięk"}
					aria-pressed={sound}
					onClick={() => {
						const element = video.current;
						// Here, in the tap: a phone allows sound only from it.
						if (element) {
							element.muted = sound;
							if (wanted) {
								setStopped(false);
								play(element);
							}
						}
						onSound(!sound);
					}}
					className="absolute right-1 bottom-1 flex size-12 items-center justify-center text-white drop-shadow-md"
				>
					{sound ? <Volume2 aria-hidden className="size-6" /> : <VolumeX aria-hidden className="size-6" />}
				</button>
			)}
		</div>
	);
}

export function ReelFailed({ onRetry }: { onRetry: () => void }) {
	return (
		<div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/70 p-5 text-center text-white">
			<p role="alert" className="text-base font-medium">
				Nie udało się odtworzyć rolki
			</p>
			<Button variant="ghost" className="h-11 text-white/75" onClick={onRetry}>
				Spróbuj ponownie
			</Button>
		</div>
	);
}

/** The frame of an order that has no reel yet. */
export function ReelInMaking({ picture }: { picture: string | undefined }) {
	return (
		<div className={frameClass}>
			<span aria-hidden className="absolute inset-0">
				<ClipPicture src={picture} label="" />
			</span>
			<div
				role="status"
				className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/72 p-5 text-center text-white"
			>
				<span className="text-lg font-semibold">W montażu</span>
				<span className="text-sm text-balance text-white/75">
					Skontaktujemy się z Tobą, gdy rolka będzie gotowa.
				</span>
			</div>
		</div>
	);
}

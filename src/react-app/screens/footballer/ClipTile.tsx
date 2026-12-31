import { useState } from "react";
import { Clapperboard, SquarePen } from "lucide-react";

/** A clip's picture, filling its box. Without one, a plain tile with the clip's place in the pool. */
export function ClipPicture({
	src,
	fallback,
	label,
}: {
	src: string | undefined;
	/** Another picture to try when this one is missing. */
	fallback?: string;
	label: string;
}) {
	const [failed, setFailed] = useState<readonly string[]>([]);
	const shown = [src, fallback].find((one) => one && !failed.includes(one));

	if (!shown) {
		return (
			<span className="flex size-full items-center justify-center overflow-hidden bg-muted p-1 text-center text-xs wrap-anywhere text-muted-foreground">
				{label}
			</span>
		);
	}
	return (
		<img
			src={shown}
			alt=""
			loading="lazy"
			draggable={false}
			onError={() => setFailed((old) => [...old, shown])}
			className="size-full object-cover"
		/>
	);
}

/** Says that the clip has a note. The tile's own name says so to a screen reader. */
export function NoteIcon({ className = "" }: { className?: string }) {
	return (
		<SquarePen
			aria-hidden
			data-testid="note-icon"
			className={`pointer-events-none text-white drop-shadow-[0_1px_2px_rgba(0,0,0,.9)] ${className}`}
		/>
	);
}

/**
 * What a tile says about its clip: used in a reel, noted, or both. The tile's own name says so to a
 * screen reader. The caller places it.
 */
export function TileSigns({
	used,
	noted,
	className,
}: {
	used: boolean;
	noted: boolean;
	className: string;
}) {
	return (
		<span
			aria-hidden
			className={`pointer-events-none flex gap-2 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,.9)] ${className}`}
		>
			{used && <Clapperboard data-testid="used-icon" className="size-4.5" />}
			{noted && <SquarePen data-testid="note-icon" className="size-4.5" />}
		</span>
	);
}

/** The yellow tick, filled. */
export function FilledTick({ className = "" }: { className?: string }) {
	return (
		<svg aria-hidden viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round" className={`text-saved ${className}`}>
			<circle cx="12" cy="12" r="10.1" fill="currentColor" />
			<path d="m7.8 12.3 2.9 2.9 5.6-6" stroke="var(--background)" strokeWidth="2" />
		</svg>
	);
}

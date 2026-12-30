import { useState } from "react";
import { SquarePen } from "lucide-react";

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

export function InReelBadge({ className = "" }: { className?: string }) {
	return (
		<span
			className={`pointer-events-none rounded-full bg-black/65 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-white ${className}`}
		>
			W rolce
		</span>
	);
}

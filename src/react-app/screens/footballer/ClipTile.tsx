import { useState } from "react";

/** A clip's picture, filling its box. Without one, a plain tile with the clip's place in the pool. */
export function ClipPicture({ src, label }: { src: string | undefined; label: string }) {
	const [failed, setFailed] = useState<string>();

	if (!src || failed === src) {
		return (
			<span className="flex size-full items-center justify-center overflow-hidden bg-muted p-1 text-center text-xs wrap-anywhere text-muted-foreground">
				{label}
			</span>
		);
	}
	return (
		<img
			src={src}
			alt=""
			loading="lazy"
			draggable={false}
			onError={() => setFailed(src)}
			className="size-full object-cover"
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

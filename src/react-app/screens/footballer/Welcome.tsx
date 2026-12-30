import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { welcomeText, type Start } from "@/lib/watching";

const SWIPE_PX = 30;

/** Lies over the first clip to be watched. A swipe up does exactly what the button does. */
export function Welcome({
	start,
	total,
	left,
	saved,
	onBegin,
	onMakeReel,
}: {
	start: Start;
	/** The clips in the pool, and how many of them "Nowe" counts. */
	total: number;
	left: number;
	/** Saved clips that are not in a reel yet. */
	saved: number;
	onBegin: () => void;
	onMakeReel: () => void;
}) {
	const from = useRef<number | null>(null);
	if (start.kind === "end") return null;
	const words = welcomeText({ total, left, saved });

	return (
		<div
			className="absolute inset-0 z-30 flex touch-none flex-col justify-end gap-5 bg-linear-to-t from-black/88 via-black/72 via-45% to-black/35 px-5 pt-6 pb-(--above-menu)"
			onTouchStart={(event) => {
				from.current = event.changedTouches[0]?.clientY ?? null;
			}}
			// The end of a touch counts as the footballer's own action, so playing may start here.
			onTouchEnd={(event) => {
				const to = event.changedTouches[0]?.clientY;
				if (from.current !== null && to !== undefined && from.current - to > SWIPE_PX) {
					event.preventDefault();
					onBegin();
				}
				from.current = null;
			}}
		>
			<div className="flex flex-col gap-2">
				<h1 className="text-3xl font-semibold tracking-tight text-balance">
					{words.title}
				</h1>
				<p className="text-base text-pretty text-white/80">{words.text}</p>
			</div>
			<div className="flex flex-col gap-1">
				<Button className="h-12 w-full" onClick={onBegin}>
					{words.button}
				</Button>
				{saved > 0 && (
					<Button variant="ghost" className="h-12 w-full" onClick={onMakeReel}>
						Zrób rolkę
					</Button>
				)}
			</div>
		</div>
	);
}

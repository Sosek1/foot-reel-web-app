import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { welcomeText, type Start } from "@/lib/watching";

const SWIPE_PX = 30;

/** Lies over the first clip to be watched. A swipe up does exactly what the button does. */
export function Welcome({
	start,
	saved,
	onBegin,
	onMakeReel,
}: {
	start: Start;
	/** Saved clips that are not in a reel yet. */
	saved: number;
	onBegin: () => void;
	onMakeReel: () => void;
}) {
	const from = useRef<number | null>(null);
	if (start.kind === "end") return null;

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
					{welcomeText(start.kind, start.count, saved)}
				</h1>
				<p className="text-base text-pretty text-white/80">
					Zapisz te, z których chcesz mieć rolkę. Kolejne klipy przesuwasz palcem w górę.
				</p>
			</div>
			<div className="flex flex-col gap-2">
				<Button className="h-12 w-full" onClick={onBegin}>
					{start.kind === "continue" ? "Oglądaj dalej" : "Oglądaj"}
				</Button>
				{saved > 0 && (
					<Button variant="secondary" className="h-12 w-full" onClick={onMakeReel}>
						Zrób rolkę
					</Button>
				)}
			</div>
		</div>
	);
}

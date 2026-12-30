import { Button } from "@/components/ui/button";
import type { Order } from "@/lib/draft";
import { sentText, type WatchableClip } from "@/lib/watching";
import { ClipPicture, FilledTick } from "./ClipTile";

export function ReelSent({
	order,
	clips,
	places,
	onRestart,
	onWatch,
	onReels,
}: {
	order: Order;
	clips: WatchableClip[];
	places: ReadonlyMap<string, number>;
	/** Starts at the first clip. Given only when none is left to watch. */
	onRestart?: () => void;
	onWatch: () => void;
	onReels: () => void;
}) {
	const byId = new Map(clips.map((clip) => [clip.id, clip]));

	return (
		// `mt-auto` below, not `justify-end` here: what does not fit then goes down, where it can be scrolled.
		<div className="flex h-full flex-col gap-6 overflow-y-auto pt-[max(24px,env(safe-area-inset-top))] pb-[calc(var(--above-menu)+8px)]">
			<div aria-hidden className="mt-auto flex min-h-28 flex-[0_1_220px] gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
				{order.clipIds.map((id) => (
					<span key={id} className="aspect-9/16 h-full shrink-0 overflow-hidden rounded-lg bg-muted">
						<ClipPicture src={byId.get(id)?.picture} label={`Klip ${places.get(id) ?? ""}`} />
					</span>
				))}
			</div>
			<div role="status" className="flex shrink-0 flex-col gap-2 px-5">
				<FilledTick className="mb-1 size-8" />
				<h1 className="text-3xl font-semibold tracking-tight text-balance">
					{sentText(order.clipIds.length)}
				</h1>
				<p className="text-base text-pretty text-muted-foreground">
					Gdy rolka będzie gotowa, skontaktujemy się z Tobą.
				</p>
			</div>
			<div className="flex shrink-0 flex-col gap-1 px-5">
				<Button className="h-12 w-full" onClick={onRestart ?? onWatch}>
					{onRestart ? "Obejrzyj od początku" : "Oglądaj dalej"}
				</Button>
				<Button variant="ghost" className="h-12 w-full" onClick={onReels}>
					Zobacz moje rolki
				</Button>
			</div>
		</div>
	);
}

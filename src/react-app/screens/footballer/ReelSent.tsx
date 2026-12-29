import { CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Order } from "@/lib/draft";
import { sentText, type WatchableClip } from "@/lib/watching";
import { ClipPicture } from "./ClipTile";

export function ReelSent({
	order,
	clips,
	places,
	onWatch,
	onReels,
}: {
	order: Order;
	clips: WatchableClip[];
	places: ReadonlyMap<string, number>;
	onWatch: () => void;
	onReels: () => void;
}) {
	const byId = new Map(clips.map((clip) => [clip.id, clip]));

	return (
		<div className="flex h-full flex-col justify-end gap-6 overflow-y-auto pt-[max(24px,env(safe-area-inset-top))] pb-[calc(max(16px,env(safe-area-inset-bottom))+8px)]">
			<div aria-hidden className="flex min-h-28 flex-[0_1_220px] gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
				{order.clipIds.map((id) => (
					<span key={id} className="aspect-9/16 h-full shrink-0 overflow-hidden rounded-lg bg-muted">
						<ClipPicture src={byId.get(id)?.picture} label={`Klip ${places.get(id) ?? ""}`} />
					</span>
				))}
			</div>
			<div role="status" className="flex flex-col gap-2 px-5">
				<CircleCheck aria-hidden className="mb-1 size-9 text-saved" />
				<h1 className="text-3xl font-semibold tracking-tight text-balance">
					{sentText(order.clipIds.length)}
				</h1>
				<p className="text-base text-pretty text-muted-foreground">
					Gdy rolka będzie gotowa, skontaktujemy się z Tobą.
				</p>
				{order.notes && (
					<p className="mt-1 line-clamp-3 text-sm wrap-anywhere">
						<span className="text-muted-foreground">Uwagi:</span> {order.notes}
					</p>
				)}
			</div>
			<div className="flex flex-col gap-1 px-5">
				<Button className="h-12 w-full" onClick={onWatch}>
					Oglądaj dalej
				</Button>
				<Button variant="ghost" className="h-12 w-full" onClick={onReels}>
					Zobacz moje rolki
				</Button>
			</div>
		</div>
	);
}

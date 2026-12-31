// A footballer's orders on their page: those that wait, and the reels of the others.
import { ChevronRight, Play } from "lucide-react";
import type { FootballerOrder } from "@/lib/api";
import { sentAt, sentDay } from "@/lib/notes";
import { clipsText } from "@/lib/watching";
import { ClipPicture } from "../footballer/ClipTile";

type Props = {
	/** All of the footballer's orders, newest first. */
	orders: FootballerOrder[];
	onOpen: (order: FootballerOrder) => void;
};

const Nothing = ({ text }: { text: string }) => (
	<p className="px-4 py-6 text-center text-sm text-muted-foreground">{text}</p>
);

export function WaitingOrders({ orders, onOpen }: Props) {
	const waiting = orders.filter((order) => !order.reel);
	if (waiting.length === 0) return <Nothing text="Nic nie czeka na montaż." />;
	return (
		<ul className="-mx-4">
			{waiting.map((order) => (
				<li key={order.id}>
					<button
						type="button"
						onClick={() => onOpen(order)}
						className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left"
					>
						<span aria-hidden className="h-15 w-11 shrink-0 overflow-hidden rounded-md bg-muted">
							<ClipPicture src={order.pictures[0]} label="" />
						</span>
						<span className="flex min-w-0 flex-1 flex-col gap-0.5">
							<span className="truncate text-sm font-medium">{clipsText(order.clipCount)}</span>
							<span className="truncate text-sm text-muted-foreground">
								{sentAt(order.createdAt)}
							</span>
						</span>
						<ChevronRight aria-hidden className="size-[18px] shrink-0 text-muted-foreground" />
					</button>
				</li>
			))}
		</ul>
	);
}

export function ReadyReels({ orders, onOpen }: Props) {
	const ready = orders.filter((order) => order.reel);
	if (ready.length === 0) return <Nothing text="Nie ma jeszcze gotowych rolek." />;
	return (
		<ul className="grid grid-cols-3 gap-2 md:grid-cols-6">
			{ready.map((order) => (
				<li key={order.id} className="aspect-9/16">
					<button
						type="button"
						aria-label={`Rolka z ${sentDay(order.createdAt)}`}
						onClick={() => onOpen(order)}
						className="relative size-full overflow-hidden rounded-lg bg-muted"
					>
						<ClipPicture src={order.reel!.picture} fallback={order.pictures[0]} label="" />
						<span
							aria-hidden
							className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-linear-to-t from-black/70 to-transparent px-2 pt-8 pb-2 text-white"
						>
							<Play className="size-4.5 fill-current" />
							<span className="text-xs font-medium tabular-nums">{sentDay(order.createdAt)}</span>
						</span>
					</button>
				</li>
			))}
		</ul>
	);
}

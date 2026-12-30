// The "Rolki" tab: what waits to be sent and what was sent.
import { ChevronRight, LoaderCircle, Play, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Order } from "@/lib/draft";
import { sentAt, sentDay } from "@/lib/notes";
import type { OrderList } from "@/lib/use-orders";
import { clipsText, savedText, type WatchableClip } from "@/lib/watching";
import { ClipPicture } from "./ClipTile";
import { NoList } from "./NoList";

export function Reels({
	clips,
	noList,
	onRetryList,
	saved,
	fresh,
	unsent,
	list,
	onRetry,
	onOpen,
	onMakeReel,
	onSendAgain,
	onWatch,
}: {
	clips: WatchableClip[];
	/** Why there are no clips, or null when the list is known. */
	noList: "loading" | "failed" | null;
	onRetryList: () => void;
	/** The saved clips, and those of them that are not in a reel yet. */
	saved: WatchableClip[];
	fresh: WatchableClip[];
	/** An order was started and is not known to have arrived. */
	unsent: boolean;
	list: OrderList;
	onRetry: () => void;
	onOpen: (order: Order) => void;
	onMakeReel: () => void;
	onSendAgain: () => void;
	onWatch: () => void;
}) {
	const orders = list.kind === "ready" ? list.orders : [];
	const waiting = orders.filter((order) => !order.reel);
	const ready = orders.filter((order) => order.reel);
	const card = saved.length > 0 || unsent;
	const pictures = new Map(clips.map((clip) => [clip.id, clip.picture]));
	const shown = (fresh.length > 0 ? fresh : saved).slice(0, 4);

	return (
		<div className="flex min-h-full flex-col">
			<div className="sticky top-0 z-10 mb-5 flex min-h-13 shrink-0 items-center justify-between gap-3 border-b bg-background pt-[max(4px,env(safe-area-inset-top))] pr-1 pb-1 pl-4">
				<h1 className="text-xl font-semibold tracking-tight">Rolki</h1>
				{/* With nothing saved there is no card, and watching is where a reel begins. */}
				{orders.length > 0 && !noList && !card && (
					<button
						type="button"
						onClick={onWatch}
						className="flex min-h-11 items-center gap-1.5 px-3 text-sm font-semibold"
					>
						<Plus aria-hidden className="size-5" />
						Nowa rolka
					</button>
				)}
			</div>

			{card && (
				<div className="mx-4 mb-5 flex flex-col gap-3.5 rounded-xl bg-card p-3.5">
					<div className="flex items-center justify-between gap-3">
						<div className="flex min-w-0 flex-col gap-0.5">
							<h2 className="text-base font-semibold">Nowa rolka</h2>
							<p className="text-sm text-pretty text-muted-foreground">
								{unsent
									? "Ta rolka nie została jeszcze wysłana."
									: fresh.length > 0
										? savedText(fresh.length)
										: "Wszystkie zapisane były już w rolce."}
							</p>
						</div>
						<div aria-hidden className="flex shrink-0 gap-0.5 overflow-hidden rounded-md">
							{shown.map((clip) => (
								<span key={clip.id} className="h-14 w-8">
									<ClipPicture src={clip.picture} label="" />
								</span>
							))}
						</div>
					</div>
					<div className="grid grid-cols-2 gap-2">
						<Button variant="secondary" className="h-12" onClick={onWatch}>
							Oglądaj dalej
						</Button>
						<Button className="h-12" onClick={unsent ? onSendAgain : onMakeReel}>
							{unsent ? "Spróbuj ponownie" : "Zrób rolkę"}
						</Button>
					</div>
				</div>
			)}

			{list.kind === "loading" && (
				<div role="status" aria-label="Wczytuję rolki" className="flex justify-center py-8">
					<LoaderCircle aria-hidden className="size-8 animate-spin" />
				</div>
			)}

			{list.kind === "failed" && (
				<div className="flex flex-col items-center gap-3 px-8 py-8 text-center">
					<p role="alert">Nie udało się pobrać rolek.</p>
					<Button variant="secondary" className="h-12 px-6" onClick={onRetry}>
						Spróbuj ponownie
					</Button>
				</div>
			)}

			{waiting.length > 0 && (
				<div className="mb-5">
					<h2 className="px-4 pb-2.5 text-base font-semibold">W montażu</h2>
					<ul>
						{waiting.map((order) => (
							<li key={order.id}>
								<button
									type="button"
									onClick={() => onOpen(order)}
									className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left"
								>
									<span aria-hidden className="h-15 w-11 shrink-0 overflow-hidden rounded-md bg-muted">
										<ClipPicture src={pictures.get(order.clipIds[0] ?? "")} label="" />
									</span>
									<span className="flex min-w-0 flex-1 flex-col gap-0.5">
										<span className="text-sm font-medium">{clipsText(order.clipIds.length)}</span>
										<span className="text-sm text-muted-foreground">{sentAt(order.createdAt)}</span>
									</span>
									<ChevronRight aria-hidden className="size-5 text-muted-foreground" />
								</button>
							</li>
						))}
					</ul>
				</div>
			)}

			{ready.length > 0 && (
				<>
					<h2 className="px-4 pb-2.5 text-base font-semibold">Gotowe</h2>
					<ul className="grid grid-cols-3 gap-2 px-4 pb-4">
						{ready.map((order) => (
							<li key={order.id}>
								<button
									type="button"
									aria-label={`Rolka z ${sentDay(order.createdAt)}`}
									onClick={() => onOpen(order)}
									className="relative block aspect-9/16 w-full overflow-hidden rounded-lg bg-muted"
								>
									<ClipPicture
										src={order.reel?.picture}
										fallback={pictures.get(order.clipIds[0] ?? "")}
										label=""
									/>
									<span
										aria-hidden
										className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-linear-to-t from-black/70 to-transparent px-2 pt-8 pb-2 text-white"
									>
										<Play className="size-4 shrink-0 fill-current" />
										<span className="truncate text-xs font-medium tabular-nums">
											{sentDay(order.createdAt)}
										</span>
									</span>
								</button>
							</li>
						))}
					</ul>
				</>
			)}

			{list.kind === "ready" && list.orders.length === 0 && !card && noList && (
				<NoList failed={noList === "failed"} onRetry={onRetryList} />
			)}

			{list.kind === "ready" && list.orders.length === 0 && !card && !noList && (
				<div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-8 text-center">
					<h2 className="text-lg font-semibold tracking-tight">Nie masz jeszcze rolki</h2>
					<p className="text-sm text-pretty text-muted-foreground">
						Obejrzyj klipy, zapisz te najlepsze i wyślij je do montażu.
					</p>
					<Button className="mt-3.5 h-12 w-50" onClick={onWatch}>
						Oglądaj klipy
					</Button>
				</div>
			)}
		</div>
	);
}

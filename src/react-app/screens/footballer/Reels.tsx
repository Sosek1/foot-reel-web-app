// The "Rolki" tab: what waits to be sent and what was sent.
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronRight, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { Order } from "@/lib/draft";
import { sentAt } from "@/lib/notes";
import { clipsText, savedText, type WatchableClip } from "@/lib/watching";
import { ClipPicture } from "./ClipTile";
import { NoList } from "./NoList";

type List = { kind: "loading" } | { kind: "failed" } | { kind: "ready"; orders: Order[] };

/** Fetched each time the tab opens, and again when an order was sent while it was open. */
function useOrders(
	sent: number,
	onRefused: (status: 401 | 403) => void,
	onOrders: (orders: Order[]) => void,
) {
	const [list, setList] = useState<List>({ kind: "loading" });

	const newest = useRef(0);

	const load = useCallback(() => {
		const own = ++newest.current;
		void api<{ orders: Order[] }>("/api/orders").then((result) => {
			// An older answer may not know the order that was just sent.
			if (own !== newest.current) return;
			if (result.ok) {
				setList({ kind: "ready", orders: result.data.orders });
				onOrders(result.data.orders);
			} else if (result.status === 401 || result.status === 403) onRefused(result.status);
			else setList({ kind: "failed" });
		});
	}, [onOrders, onRefused]);

	useEffect(load, [load, sent]);

	return {
		list,
		retry: () => {
			setList({ kind: "loading" });
			load();
		},
	};
}

export function Reels({
	clips,
	noList,
	onRetryList,
	saved,
	fresh,
	unsent,
	sent,
	onOrders,
	onRefused,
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
	/** Grows with every order that arrives. */
	sent: number;
	onOrders: (orders: Order[]) => void;
	onRefused: (status: 401 | 403) => void;
	onOpen: (order: Order) => void;
	onMakeReel: () => void;
	onSendAgain: () => void;
	onWatch: () => void;
}) {
	const { list, retry } = useOrders(sent, onRefused, onOrders);
	const card = saved.length > 0 || unsent;
	const pictures = new Map(clips.map((clip) => [clip.id, clip.picture]));
	const shown = (fresh.length > 0 ? fresh : saved).slice(0, 4);

	return (
		<div className="flex min-h-full flex-col">
			<h1 className="px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 text-xl font-semibold tracking-tight">
				Rolki
			</h1>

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
					<Button variant="secondary" className="h-12 px-6" onClick={retry}>
						Spróbuj ponownie
					</Button>
				</div>
			)}

			{list.kind === "ready" && list.orders.length > 0 && (
				<>
					<h2 className="px-4 py-1 text-sm font-medium text-muted-foreground">Wysłane do montażu</h2>
					<ul>
						{list.orders.map((order) => (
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
				</>
			)}

			{list.kind === "ready" && list.orders.length === 0 && !card && noList && (
				<NoList failed={noList === "failed"} onRetry={onRetryList} />
			)}

			{list.kind === "ready" && list.orders.length === 0 && !card && !noList && (
				<div className="flex flex-col items-center gap-1.5 px-8 pt-36 text-center">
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

// The "Zamówienia" tab: every order footballers sent, the newest first.
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, type AdminOrderSummary, type ApiResult } from "@/lib/api";
import { sentDay } from "@/lib/notes";
import type { ReelUpload } from "@/lib/reel-upload";
import { orderText } from "@/lib/watching";
import { ClipPicture } from "../footballer/ClipTile";

type List = { kind: "loading" } | { kind: "failed" } | { kind: "loaded"; orders: AdminOrderSummary[] };

export function AdminOrders({
	covered,
	version,
	upload,
	onRefused,
	onOpen,
}: {
	/** An order is over the list. */
	covered: boolean;
	/** Grows when a removal of a reel was answered. */
	version: number;
	/** The state of the reel on its way, after each change of which one may have arrived. */
	upload: ReelUpload["state"] | null;
	/** Leaves the screen on 401 or 403, and then answers true. */
	onRefused: (result: ApiResult<unknown>) => boolean;
	onOpen: (orderId: string) => void;
}) {
	const [list, setList] = useState<List>({ kind: "loading" });

	/** The last fetch over a shown list failed, so what is on the screen may be old. */
	const [stale, setStale] = useState(false);
	/** "Spróbuj ponownie" in that notice was pressed and has no answer yet. */
	const [retrying, setRetrying] = useState(false);
	/** Answers can come out of order, and an older one must not replace a newer list. */
	const newest = useRef(0);

	const load = useCallback(() => {
		const own = ++newest.current;
		void api<{ orders: AdminOrderSummary[] }>("/api/admin/orders").then((result) => {
			if (own !== newest.current) return;
			setRetrying(false);
			if (result.ok) {
				setStale(false);
				setList({ kind: "loaded", orders: result.data.orders });
			} else if (!onRefused(result)) {
				// What is on the screen stays when only a later fetch fails.
				setList((old) => (old.kind === "loaded" ? old : { kind: "failed" }));
				setStale(true);
			}
		});
	}, [onRefused]);

	// When the tab opens, because nothing announces a new order, and whenever a reel may have
	// arrived or gone: an order was closed, a removal answered, the upload moved on.
	useEffect(() => {
		if (!covered) load();
	}, [load, covered, version, upload]);

	return (
		<>
			<h1 className="text-xl font-semibold tracking-tight">Zamówienia</h1>

			{list.kind === "loading" && <p className="text-muted-foreground">Ładowanie…</p>}
			{list.kind === "failed" && (
				<div className="flex flex-col items-start gap-3">
					<p role="alert">Nie udało się pobrać zamówień.</p>
					<Button
						variant="outline"
						className="h-11"
						onClick={() => {
							setList({ kind: "loading" });
							load();
						}}
					>
						Spróbuj ponownie
					</Button>
				</div>
			)}
			{list.kind === "loaded" && stale && (
				// Stays in sight: the list may be far down when it is come back to.
				<div className="sticky top-[env(safe-area-inset-top)] z-10 -mx-4 flex flex-col items-start gap-3 bg-background px-4 py-2">
					<p role="alert">
						Nie udało się odświeżyć zamówień. To, co widać, może być nieaktualne.
					</p>
					<Button
						variant="outline"
						className="h-11"
						disabled={retrying}
						onClick={() => {
							setRetrying(true);
							load();
						}}
					>
						{retrying ? "Odświeżam…" : "Spróbuj ponownie"}
					</Button>
				</div>
			)}
			{list.kind === "loaded" && list.orders.length === 0 && (
				<div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-4 text-center">
					<h2 className="text-lg font-semibold tracking-tight">Nie ma jeszcze zamówień</h2>
					<p className="text-sm text-pretty text-muted-foreground">
						Pojawią się tutaj, gdy piłkarz wyśle wybrane klipy.
					</p>
				</div>
			)}
			{list.kind === "loaded" && list.orders.length > 0 && (
				<ul className="-mx-4">
					{list.orders.map((order) => (
						<li key={order.id}>
							<button
								type="button"
								onClick={() => onOpen(order.id)}
								className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left"
							>
								<span aria-hidden className="h-15 w-11 shrink-0 overflow-hidden rounded-md bg-muted">
									<ClipPicture src={order.picture} label="" />
								</span>
								<span className="flex min-w-0 flex-1 flex-col gap-0.5">
									<span className="truncate text-sm font-medium">
										{order.footballer.name ?? "Nieznany piłkarz"}
									</span>
									<span className="truncate text-sm text-muted-foreground">
										{orderText(order.clipCount, order.hasReel)}
									</span>
								</span>
								<span className="shrink-0 text-xs text-muted-foreground">
									{sentDay(order.createdAt)}
								</span>
								<ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
							</button>
						</li>
					))}
				</ul>
			)}
		</>
	);
}

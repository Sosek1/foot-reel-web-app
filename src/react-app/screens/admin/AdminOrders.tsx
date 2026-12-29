// The "Zamówienia" tab: every order footballers sent, the newest first.
import { useCallback, useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, type AdminOrderSummary, type ApiResult } from "@/lib/api";
import { sentDay } from "@/lib/notes";
import { clipsText } from "@/lib/watching";
import { ClipPicture } from "../footballer/ClipTile";

type List = { kind: "loading" } | { kind: "failed" } | { kind: "loaded"; orders: AdminOrderSummary[] };

export function AdminOrders({
	onRefused,
	onOpen,
}: {
	/** Leaves the screen on 401 or 403, and then answers true. */
	onRefused: (result: ApiResult<unknown>) => boolean;
	onOpen: (orderId: string) => void;
}) {
	const [list, setList] = useState<List>({ kind: "loading" });

	// Fetched each time the tab opens, because nothing announces a new order.
	const load = useCallback(() => {
		void api<{ orders: AdminOrderSummary[] }>("/api/admin/orders").then((result) => {
			if (result.ok) setList({ kind: "loaded", orders: result.data.orders });
			else if (!onRefused(result)) setList({ kind: "failed" });
		});
	}, [onRefused]);

	useEffect(load, [load]);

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
										{clipsText(order.clipCount)}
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

// The "Piłkarze" tab: the footballers, those who wait for a reel first, and adding one.
import { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ApiResult, FootballerList, ListedFootballer, UnknownFootballer } from "@/lib/api";
import { clipCountText, ordersText, waitingFirst } from "@/lib/footballers";
import type { Fresh } from "@/lib/fresh";
import { initials } from "@/lib/initials";
import { AddFootballerDialog } from "./AddFootballerDialog";
import { PasswordDialog, type Credentials } from "./PasswordDialog";
import { StaleNotice } from "./StaleNotice";

type Open = { kind: "add" } | { kind: "password"; credentials: Credentials } | null;

export function Footballers({
	list,
	onRetry,
	onRefresh,
	onAnew,
	onRefused,
	onOpen,
}: {
	list: Fresh<FootballerList>;
	onRetry: () => void;
	/** Fetches the list again in the background. */
	onRefresh: () => void;
	/** Fetches it again, showing none until it is here. */
	onAnew: () => void;
	/** Leaves the screen on 401 or 403, and then answers true. */
	onRefused: (result: ApiResult<unknown>) => boolean;
	onOpen: (footballer: ListedFootballer | (UnknownFootballer & { name: null; email: null })) => void;
}) {
	const [open, setOpen] = useState<Open>(null);
	const [unclear, setUnclear] = useState(false);
	const footballers = list.kind === "loaded" ? waitingFirst(list.data.footballers) : null;
	/** Owners of orders who are not footballers any more: a row each, after all the others. */
	const unknown = list.kind === "loaded" ? list.data.unknown : [];
	const rows = [
		...(footballers ?? []),
		...unknown.map((one) => ({ ...one, name: null, email: null })),
	];

	function add() {
		setUnclear(false);
		setOpen({ kind: "add" });
	}

	return (
		<>
			<div className="flex items-center justify-between gap-3">
				<h1 className="text-xl font-semibold tracking-tight">Piłkarze</h1>
				<button
					type="button"
					aria-label="Dodaj piłkarza"
					onClick={add}
					className="-mr-3 flex size-12 shrink-0 items-center justify-center"
				>
					<Plus aria-hidden className="size-7" />
				</button>
			</div>

			{unclear && (
				<Alert>
					<AlertDescription>
						Nie wiemy, czy konto powstało. Jeśli piłkarz jest na liście, użyj „Ustaw nowe hasło”,
						aby dostać dla niego hasło. Jeśli go nie ma, dodaj go jeszcze raz.
					</AlertDescription>
				</Alert>
			)}

			{list.kind === "loading" && <p className="text-muted-foreground">Ładowanie…</p>}
			{list.kind === "failed" && (
				<div className="flex flex-col items-start gap-3">
					<p role="alert">Nie udało się pobrać listy piłkarzy.</p>
					<Button variant="outline" className="h-11" onClick={onRetry}>
						Spróbuj ponownie
					</Button>
				</div>
			)}
			{list.kind === "loaded" && list.stale && (
				<StaleNotice
					text="Nie udało się odświeżyć listy. To, co widać, może być nieaktualne."
					retrying={list.retrying}
					onRetry={onRetry}
				/>
			)}
			{footballers && rows.length === 0 && (
				<div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-4 text-center">
					<h2 className="text-lg font-semibold tracking-tight">Nie ma jeszcze piłkarzy</h2>
					<p className="text-sm text-pretty text-muted-foreground">
						Dodaj pierwszego, żeby wysłać mu klipy.
					</p>
					<Button className="mt-3.5 h-12 w-50" onClick={add}>
						Dodaj piłkarza
					</Button>
				</div>
			)}
			{rows.length > 0 && (
				<ul className="-mx-4">
					{rows.map((footballer) => (
						<li key={footballer.id}>
							<button
								type="button"
								onClick={() => onOpen(footballer)}
								className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left"
							>
								<span
									aria-hidden
									className="flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary text-[15px] font-medium"
								>
									{footballer.name === null ? "?" : initials(footballer.name)}
								</span>
								<span className="flex min-w-0 flex-1 flex-col gap-0.5">
									<span className="truncate text-sm font-medium">
										{footballer.name ?? "Nieznany piłkarz"}
									</span>
									<span className="truncate text-sm text-muted-foreground">
										{clipCountText(footballer.clips)}
									</span>
								</span>
								{footballer.waiting > 0 && (
									<span className="flex shrink-0 items-center gap-2 text-sm font-medium">
										{/* Nobody to wait for, so no dot. */}
										{footballer.name !== null && (
											<span aria-hidden className="size-2 rounded-full bg-saved" />
										)}
										{ordersText(footballer.waiting)}
									</span>
								)}
								<ChevronRight aria-hidden className="size-[18px] shrink-0 text-muted-foreground" />
							</button>
						</li>
					))}
				</ul>
			)}

			{open?.kind === "add" && (
				<AddFootballerDialog
					onRefused={onRefused}
					onClose={() => setOpen(null)}
					onCreated={({ footballer, password }) => {
						setOpen({ kind: "password", credentials: { email: footballer.email, password } });
					}}
					onUnclear={() => {
						setOpen(null);
						setUnclear(true);
						onAnew();
					}}
				/>
			)}
			{open?.kind === "password" && (
				<PasswordDialog
					credentials={open.credentials}
					// Not earlier: the list is not refreshed beneath a password that is shown once.
					onClose={() => {
						setOpen(null);
						onRefresh();
					}}
				/>
			)}
		</>
	);
}

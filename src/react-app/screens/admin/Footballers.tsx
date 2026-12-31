// The "Piłkarze" tab: the footballers, those who wait for a reel first, and adding one.
import { useState } from "react";
import { ChevronRight, Plus, Search } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ApiResult, FootballerList, ListedFootballer, UnknownFootballer } from "@/lib/api";
import { clipCountText, ordersText, search, waitingFirst } from "@/lib/footballers";
import type { Fresh } from "@/lib/fresh";
import { initials } from "@/lib/initials";
import { AddFootballerDialog } from "./AddFootballerDialog";
import { FootballersTable } from "./FootballersTable";
import { PasswordDialog, type Credentials } from "./PasswordDialog";
import { StaleNotice } from "./StaleNotice";

/** A row of the list: a footballer, or an account that is no longer one. */
export type Row =
	| ListedFootballer
	| (UnknownFootballer & { name: null; email: null });

export function Footballers({
	list,
	onRetry,
	onRefresh,
	onAnew,
	adding,
	onAdding,
	onRefused,
	onOpen,
}: {
	list: Fresh<FootballerList>;
	onRetry: () => void;
	/** Fetches the list again in the background. */
	onRefresh: () => void;
	/** Fetches it again, showing none until it is here. */
	onAnew: () => void;
	/** The window for adding a footballer is open. */
	adding: boolean;
	onAdding: (adding: boolean) => void;
	/** Leaves the screen on 401 or 403, and then answers true. */
	onRefused: (result: ApiResult<unknown>) => boolean;
	onOpen: (footballer: Row) => void;
}) {
	/** The new footballer's password, shown once. */
	const [password, setPassword] = useState<Credentials | null>(null);
	const [query, setQuery] = useState("");
	const [unclear, setUnclear] = useState(false);
	const footballers = list.kind === "loaded" ? waitingFirst(list.data.footballers) : null;
	/** Owners of orders who are not footballers any more: a row each, after all the others. */
	const unknown = list.kind === "loaded" ? list.data.unknown : [];
	const rows: Row[] = [
		...(footballers ?? []),
		...unknown.map((one) => ({ ...one, name: null, email: null }) as const),
	];

	return (
		<>
			<div className="flex items-center justify-between gap-3 md:hidden">
				<h1 className="text-xl font-semibold tracking-tight">Piłkarze</h1>
				<button
					type="button"
					aria-label="Dodaj piłkarza"
					onClick={() => onAdding(true)}
					className="-mr-3 flex size-12 shrink-0 items-center justify-center"
				>
					<Plus aria-hidden className="size-7" />
				</button>
			</div>

			{/* Not once it is acted on: the window for adding opens from several places. */}
			{unclear && !adding && (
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
					<Button className="mt-3.5 h-12 w-50" onClick={() => onAdding(true)}>
						Dodaj piłkarza
					</Button>
				</div>
			)}
			{rows.length > 0 && (
				<ul className="-mx-4 md:hidden">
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

			{rows.length > 0 && (
				<div className="@container hidden flex-col gap-4 md:flex">
					<div className="relative w-70 max-w-full">
						<Search
							aria-hidden
							className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
						/>
						<Input
							type="search"
							aria-label="Szukaj piłkarza"
							placeholder="Szukaj piłkarza"
							className="h-9 pl-8"
							value={query}
							onChange={(event) => setQuery(event.target.value)}
						/>
					</div>
					<FootballersTable rows={search(rows, query)} onOpen={onOpen} />
				</div>
			)}

			{adding && (
				<AddFootballerDialog
					onRefused={onRefused}
					onClose={() => {
						setUnclear(false);
						onAdding(false);
					}}
					onCreated={({ footballer, password }) => {
						setUnclear(false);
						onAdding(false);
						setPassword({ email: footballer.email, password });
					}}
					onUnclear={() => {
						onAdding(false);
						setUnclear(true);
						onAnew();
					}}
				/>
			)}
			{password && (
				<PasswordDialog
					credentials={password}
					// The new footballer is not in the list yet.
					onClose={() => {
						setPassword(null);
						onRefresh();
					}}
				/>
			)}
		</>
	);
}

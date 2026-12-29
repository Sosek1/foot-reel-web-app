// The "Piłkarze" tab: the footballers, and adding one.
import { useCallback, useEffect, useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api, type ApiResult, type Footballer } from "@/lib/api";
import { initials } from "@/lib/initials";
import { AddFootballerDialog } from "./AddFootballerDialog";
import { PasswordDialog, type Credentials } from "./PasswordDialog";

type List =
	| { kind: "loading" }
	| { kind: "failed" }
	| { kind: "loaded"; footballers: Footballer[] };

type Open = { kind: "add" } | { kind: "password"; credentials: Credentials } | null;

export function Footballers({
	onRefused,
	onOpen,
}: {
	/** Leaves the screen on 401 or 403, and then answers true. */
	onRefused: (result: ApiResult<unknown>) => boolean;
	onOpen: (footballer: Footballer) => void;
}) {
	const [list, setList] = useState<List>({ kind: "loading" });
	const [open, setOpen] = useState<Open>(null);
	const [unclear, setUnclear] = useState(false);

	const load = useCallback(() => {
		void api<{ footballers: Footballer[] }>("/api/admin/footballers").then((result) => {
			if (result.ok) setList({ kind: "loaded", footballers: result.data.footballers });
			else if (!onRefused(result)) setList({ kind: "failed" });
		});
	}, [onRefused]);

	useEffect(load, [load]);

	const reload = () => {
		setList({ kind: "loading" });
		load();
	};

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
					<Button variant="outline" className="h-11" onClick={reload}>
						Spróbuj ponownie
					</Button>
				</div>
			)}
			{list.kind === "loaded" && list.footballers.length === 0 && (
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
			{list.kind === "loaded" && list.footballers.length > 0 && (
				<ul className="-mx-4">
					{list.footballers.map((footballer) => (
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
									{initials(footballer.name)}
								</span>
								<span className="flex min-w-0 flex-1 flex-col gap-0.5">
									<span className="truncate text-sm font-medium">{footballer.name}</span>
									<span className="truncate text-sm text-muted-foreground">{footballer.email}</span>
								</span>
								<ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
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
						reload();
					}}
				/>
			)}
			{open?.kind === "password" && (
				<PasswordDialog
					credentials={open.credentials}
					// Not earlier: a refused reload would leave this screen and lose the password.
					onClose={() => {
						setOpen(null);
						load();
					}}
				/>
			)}
		</>
	);
}

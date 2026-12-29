import { useCallback, useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api, type ApiResult, type Footballer } from "@/lib/api";
import { initials } from "@/lib/initials";
import { useBack } from "@/lib/use-back";
import { AddFootballerDialog } from "./admin/AddFootballerDialog";
import { AdminClipPreview } from "./admin/AdminClipPreview";
import { AdminFrame, type AdminTab } from "./admin/AdminFrame";
import { AdminOrderScreen } from "./admin/AdminOrder";
import { AdminOrders } from "./admin/AdminOrders";
import { AdminProfile } from "./admin/AdminProfile";
import { FootballerClips } from "./admin/FootballerClips";
import { NewPasswordDialog } from "./admin/NewPasswordDialog";
import { PasswordDialog, type Credentials } from "./admin/PasswordDialog";
import type { ScreenProps } from "./types";

type List =
	| { kind: "loading" }
	| { kind: "failed" }
	| { kind: "loaded"; footballers: Footballer[] };

/** The screens over the tabs, in the order they can be opened. */
type Over =
	| { kind: "order"; id: string }
	| { kind: "preview"; footballerId: string; clipId: string; name: string };

type Open =
	| { kind: "add" }
	| { kind: "confirm"; footballer: Footballer }
	| { kind: "password"; credentials: Credentials }
	| null;

export function AdminScreen({
	user,
	onLogOut,
	onRefused,
}: ScreenProps & { onRefused: (status: 401 | 403) => void }) {
	const [tab, setTab] = useState<AdminTab>("footballers");
	const [list, setList] = useState<List>({ kind: "loading" });
	const [open, setOpen] = useState<Open>(null);
	const [unclear, setUnclear] = useState(false);
	/** Whose clips are open, if anyone's. */
	const [pool, setPool] = useState<Footballer | null>(null);
	const { back, screens } = useBack<Over>();

	/** Leaves the screen if the server no longer lets this person in. */
	const refused = useCallback(
		(result: ApiResult<unknown>) => {
			if (result.ok || (result.status !== 401 && result.status !== 403)) return false;
			onRefused(result.status);
			return true;
		},
		[onRefused],
	);

	const load = useCallback(() => {
		void api<{ footballers: Footballer[] }>("/api/admin/footballers").then((result) => {
			if (result.ok) setList({ kind: "loaded", footballers: result.data.footballers });
			else if (!refused(result)) setList({ kind: "failed" });
		});
	}, [refused]);

	useEffect(load, [load]);

	const reload = () => {
		setList({ kind: "loading" });
		load();
	};

	const frame = {
		tab,
		// Also the open one: it closes what is over it.
		onTab: (next: AdminTab) => {
			setTab(next);
			back.clear();
		},
		initials: initials(user.name),
	};

	// The menu is hidden over a pool, because an upload lives there.
	if (pool) {
		return (
			<AdminFrame {...frame} menu={false} view={pool.id}>
				<FootballerClips footballer={pool} onRefused={refused} onBack={() => setPool(null)} />
			</AdminFrame>
		);
	}

	if (tab === "orders") {
		const order = screens.find((screen) => screen.kind === "order");
		const preview = screens.find((screen) => screen.kind === "preview");
		return (
			<AdminFrame
				{...frame}
				menu
				view={tab}
				over={
					order && (
						<AdminOrderScreen
							key={order.id}
							orderId={order.id}
							onRefused={refused}
							onPreview={(footballerId, clipId, name) =>
								back.open({ kind: "preview", footballerId, clipId, name })
							}
							onBack={back.close}
						/>
					)
				}
				cover={
					preview && (
						<AdminClipPreview
							footballerId={preview.footballerId}
							clipId={preview.clipId}
							name={preview.name}
							onRefused={refused}
							onClose={back.close}
						/>
					)
				}
			>
				<AdminOrders onRefused={refused} onOpen={(id) => back.open({ kind: "order", id })} />
			</AdminFrame>
		);
	}

	if (tab === "profile") {
		return (
			<AdminFrame {...frame} menu view={tab}>
				<AdminProfile user={user} onLogOut={onLogOut} />
			</AdminFrame>
		);
	}

	return (
		<AdminFrame {...frame} menu view={tab}>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h1 className="text-2xl font-semibold">Piłkarze</h1>
				<Button
					className="h-11 text-base"
					onClick={() => {
						setUnclear(false);
						setOpen({ kind: "add" });
					}}
				>
					Dodaj piłkarza
				</Button>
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
				<p className="text-muted-foreground">
					Nie ma jeszcze piłkarzy. Dodaj pierwszego przyciskiem „Dodaj piłkarza”.
				</p>
			)}
			{list.kind === "loaded" && list.footballers.length > 0 && (
				<ul className="divide-y rounded-xl border">
					{list.footballers.map((footballer) => (
						<li
							key={footballer.id}
							className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
						>
							<div className="min-w-0">
								<p className="font-medium break-words">{footballer.name}</p>
								<p className="text-sm break-all text-muted-foreground">{footballer.email}</p>
							</div>
							<div className="flex shrink-0 flex-wrap gap-2">
								<Button className="h-11" onClick={() => setPool(footballer)}>
									Klipy
								</Button>
								<Button
									variant="outline"
									className="h-11"
									onClick={() => setOpen({ kind: "confirm", footballer })}
								>
									Ustaw nowe hasło
								</Button>
							</div>
						</li>
					))}
				</ul>
			)}

			{open?.kind === "add" && (
				<AddFootballerDialog
					onRefused={refused}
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
			{open?.kind === "confirm" && (
				<NewPasswordDialog
					footballer={open.footballer}
					onRefused={refused}
					onClose={() => setOpen(null)}
					onReplaced={(password) => {
						setUnclear(false);
						setOpen({ kind: "password", credentials: { email: open.footballer.email, password } });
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
		</AdminFrame>
	);
}

// One footballer's page: who they are, the orders that wait, the ready reels and all their clips.
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ApiResult, FootballerOrder, PageFootballer, PoolClip } from "@/lib/api";
import type { PageTab } from "@/lib/footballers";
import { initials } from "@/lib/initials";
import type { ReelUpload } from "@/lib/reel-upload";
import { keepOrderLinks } from "@/lib/keep-links";
import { useFresh } from "@/lib/use-fresh";
import { useOnChange } from "@/lib/use-on-change";
import { NewPasswordDialog } from "./NewPasswordDialog";
import { PageClips } from "./PageClips";
import { ReadyReels, WaitingOrders } from "./PageOrders";
import { PasswordDialog, type Credentials } from "./PasswordDialog";
import { StaleNotice } from "./StaleNotice";

type Open =
	| { kind: "confirm" }
	| { kind: "password"; credentials: Credentials }
	| null;

const TABS: [PageTab, string][] = [
	["orders", "Zamówienia"],
	["reels", "Rolki"],
	["clips", "Klipy"],
];

export function FootballerPage({
	footballer,
	startsOn,
	version,
	ordersVersion,
	upload,
	orderOpen,
	covered,
	onRefused,
	onHold,
	sending,
	onSend,
	onPreview,
	onOpenOrder,
	onBack,
}: {
	footballer: PageFootballer;
	startsOn: PageTab;
	/** Grows when a clip may have gone or come, so that the clips are fetched again. */
	version: number;
	/** Grows when a removal of a reel was answered. */
	ordersVersion: number;
	/** The state of the reel on its way, after each change of which one may have arrived. */
	upload: ReelUpload["state"] | null;
	/** One of the orders lies over this page. */
	orderOpen: boolean;
	/** Something lies over this page: an order or a preview. */
	covered: boolean;
	/** Leaves the screen on 401 or 403, and then answers true. */
	onRefused: (result: ApiResult<unknown>) => boolean;
	/** Stops the phone's Back from closing this page, and lets it again. */
	onHold: (held: boolean) => void;
	/** Files are being sent, which lasts seconds. */
	sending: boolean;
	onSend: () => void;
	onPreview: (clip: PoolClip) => void;
	onOpenOrder: (order: FootballerOrder) => void;
	onBack: () => void;
}) {
	const { id, email } = footballer;
	const name = footballer.name ?? "Nieznany piłkarz";
	/** An account that is no longer a footballer's takes no clips and no password. */
	const account = footballer.name !== null && email !== null ? { id, name, email } : null;
	const [tab, setTab] = useState(startsOn);
	const [open, setOpen] = useState<Open>(null);

	const orders = useFresh<{ orders: FootballerOrder[] }>(
		`/api/admin/footballers/${id}/orders`,
		onRefused,
		keepOrderLinks,
	);
	const { refresh } = orders;
	// An order that was closed, a reel that moved on or a removal may have changed them.
	useOnChange(
		orderOpen,
		useCallback(() => {
			if (!orderOpen) refresh();
		}, [orderOpen, refresh]),
	);
	useOnChange(upload, refresh);
	useOnChange(ordersVersion, refresh);

	// A password is shown once. Not while a preview is over the page, which Back must still close.
	const held = !covered && open?.kind === "password";
	useEffect(() => {
		onHold(held);
		return () => onHold(false);
	}, [held, onHold]);

	const list = orders.state;
	const shown = list.kind === "loaded" ? list.data.orders : null;

	/** A phone shows the chosen tab's section, a wide screen all of them as panels. */
	const panel = (own: PageTab) =>
		`${tab === own ? "flex" : "hidden"} min-w-0 flex-col gap-4 md:flex md:gap-3.5 md:rounded-xl md:bg-card md:p-4`;
	const title = (text: string) => <h2 className="hidden text-base font-medium md:block">{text}</h2>;
	const password = account && (
		<Button
			variant="ghost"
			className="h-11 self-start text-muted-foreground"
			onClick={() => setOpen({ kind: "confirm" })}
		>
			Ustaw nowe hasło
		</Button>
	);

	return (
		<>
			{/* On a wide screen the bar's path names the footballer and leads back. */}
			<div className="-mx-3 grid grid-cols-[48px_minmax(0,1fr)_48px] items-center md:hidden">
				<button
					type="button"
					aria-label="Wróć do piłkarzy"
					onClick={onBack}
					className="flex size-12 items-center justify-center"
				>
					<ChevronLeft aria-hidden className="size-7" />
				</button>
				<h1 className="text-center text-base font-semibold wrap-anywhere">{name}</h1>
			</div>

			<div className="flex flex-col gap-2">
				<div className="flex items-center gap-3">
					<span
						aria-hidden
						className="flex size-12 shrink-0 items-center justify-center rounded-full bg-secondary text-base font-medium"
					>
						{account ? initials(name) : "?"}
					</span>
					<div className="min-w-0 flex-1">
						<p className="hidden text-lg font-semibold tracking-tight wrap-anywhere md:block">
							{name}
						</p>
						<p className="text-sm break-all text-muted-foreground">{email}</p>
					</div>
					{account && (
						<Button className="h-11 shrink-0 md:hidden" disabled={sending} onClick={onSend}>
							Wyślij klipy
						</Button>
					)}
				</div>
				{password}
			</div>

			<div className="sticky top-[env(safe-area-inset-top)] z-10 -mx-4 flex border-b bg-background md:hidden">
				{TABS.map(([own, label]) => (
					<button
						key={own}
						type="button"
						aria-pressed={tab === own}
						onClick={() => setTab(own)}
						className={`min-h-11 flex-1 text-sm font-medium ${tab === own ? "text-foreground shadow-[inset_0_-1.5px_0_var(--foreground)]" : "text-muted-foreground"}`}
					>
						{label}
					</button>
				))}
			</div>

			<div className={tab === "clips" ? "hidden flex-col gap-4 md:flex" : "flex flex-col gap-4"}>
				{list.kind === "loading" && <p className="text-muted-foreground">Ładowanie…</p>}
				{list.kind === "failed" && (
					<div className="flex flex-col items-start gap-3">
						<p role="alert">Nie udało się pobrać zamówień.</p>
						<Button variant="outline" className="h-11" onClick={orders.retry}>
							Spróbuj ponownie
						</Button>
					</div>
				)}
				{list.kind === "loaded" && list.stale && (
					<StaleNotice
						sticky={false}
						text="Nie udało się odświeżyć zamówień. To, co widać, może być nieaktualne."
						retrying={list.retrying}
						onRetry={orders.retry}
					/>
				)}
				{shown && (
					<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
						<section aria-label="Zamówienia" className={panel("orders")}>
							{title("Zamówienia")}
							<WaitingOrders orders={shown} onOpen={onOpenOrder} />
						</section>
						<section aria-label="Rolki" className={panel("reels")}>
							{title("Gotowe rolki")}
							<ReadyReels orders={shown} onOpen={onOpenOrder} />
						</section>
					</div>
				)}
			</div>
			<section aria-label="Klipy" className={panel("clips")}>
				<PageClips
					footballerId={id}
					version={version}
					ordersVersion={ordersVersion}
					upload={upload}
					orderOpen={orderOpen}
					onRefused={onRefused}
					onPreview={onPreview}
				/>
			</section>

			{account && open?.kind === "confirm" && (
				<NewPasswordDialog
					footballer={account}
					onRefused={onRefused}
					onClose={() => setOpen(null)}
					onReplaced={(password) =>
						setOpen({ kind: "password", credentials: { email: account.email, password } })
					}
				/>
			)}
			{open?.kind === "password" && (
				<PasswordDialog credentials={open.credentials} onClose={() => setOpen(null)} />
			)}
		</>
	);
}

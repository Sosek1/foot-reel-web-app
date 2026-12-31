// One order, with everything needed to assemble its reel outside the app. Never log a name or a
// link.
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { ChevronLeft, ChevronRight, Copy, Download, Link as LinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, type AdminOrder, type ApiResult } from "@/lib/api";
import { initials } from "@/lib/initials";
import { keepAdminOrderLinks } from "@/lib/keep-links";
import { orderSize, readNotes, sentAt } from "@/lib/notes";
import { useOnChange } from "@/lib/use-on-change";
import type { ReelSending } from "@/lib/use-reel-upload";
import { ClipPicture } from "../footballer/ClipTile";
import { OrderReel } from "./OrderReel";
import { StaleNotice } from "./StaleNotice";

type State =
	| { kind: "loading" }
	| { kind: "failed" }
	| { kind: "missing" }
	| { kind: "loaded"; order: AdminOrder };

/** From `md` up the notes and the clips are panels, as on the footballer's page. */
const PANEL = "flex min-w-0 flex-col md:rounded-xl md:bg-card md:p-4";

/** How long the word "Skopiowano" stays. */
const COPIED_MS = 1500;

export function AdminOrderScreen({
	orderId,
	title,
	uploading,
	reel,
	covered,
	reelInput,
	onLoaded,
	onCheck,
	onPreviewReel,
	onRefused,
	onRemovalAnswered,
	onPreview,
	onBack,
}: {
	orderId: string;
	/** The order's name, which the bar's path shows on a wide screen. */
	title: string;
	/** What is on its way, which a download could stop. */
	uploading: "clips" | "reel" | null;
	reel: ReelSending;
	/** A preview or the check lies over the order. */
	covered: boolean;
	/** The reel's file input, which the bar opens too. */
	reelInput: RefObject<HTMLInputElement | null>;
	/** Each time the order was fetched: whether it has a reel, and whether its account takes one. */
	onLoaded: (orderId: string, ready: boolean, takes: boolean) => void;
	onCheck: (order: AdminOrder, file: File) => void;
	onPreviewReel: (reelId: string, name: string, url: string) => void;
	/** Leaves the screen on 401 or 403, and then answers true. */
	onRefused: (result: ApiResult<unknown>) => boolean;
	/** Also when this screen is already closed. */
	onRemovalAnswered: () => void;
	onPreview: (footballerId: string, clipId: string, name: string) => void;
	onBack: () => void;
}) {
	const [state, setState] = useState<State>({ kind: "loading" });
	/** The last fetch failed, so what is on the screen may be old. */
	const [stale, setStale] = useState(false);
	/** "Spróbuj ponownie" over old data has no answer yet. */
	const [retrying, setRetrying] = useState(false);
	const newest = useRef(0);
	const { forget } = reel;
	/** False once the order is closed: what it learns then says nothing about the next one. */
	const shown = useRef(true);
	useEffect(() => {
		shown.current = true;
		return () => {
			shown.current = false;
		};
	}, []);
	/** A load that was asked for and has no answer yet. One that overtakes it takes this over. */
	const owed = useRef(false);

	/** Only a load that was asked for leaves the screen on a refusal: files may not be sent yet. */
	const load = useCallback((asked: boolean) => {
		const own = ++newest.current;
		owed.current ||= asked;
		void api<{ order: AdminOrder }>(`/api/admin/orders/${orderId}`).then((result) => {
			// An older answer may still show a reel that was removed since.
			if (own !== newest.current) return;
			const mayLeave = owed.current;
			owed.current = false;
			setRetrying(false);
			if (result.ok) {
				const { order } = result.data;
				setStale(false);
				setState((old) => ({
					kind: "loaded",
					order: old.kind === "loaded" ? keepAdminOrderLinks(old.order, order) : order,
				}));
				if (shown.current) {
					onLoaded(orderId, order.reel !== null, order.footballer.name !== null);
				}
				// The order now says what arrived.
				forget();
			} else if (result.status === 404) {
				setState({ kind: "missing" });
				// The bar's button goes with the order.
				if (shown.current) onLoaded(orderId, false, false);
			} else if (!(mayLeave && onRefused(result))) {
				// What is on the screen stays when only a later fetch fails.
				setState((old) => (old.kind === "loaded" ? old : { kind: "failed" }));
				setStale(true);
			}
		});
	}, [orderId, onRefused, forget, onLoaded]);

	/** Changes when a reel for this order arrived or was dropped. */
	const own = reel.current?.orderId === orderId ? reel.current.state : null;
	const settled = own === "sent" ? "sent" : own === null ? "none" : "on the way";
	// On opening, and again after each of those changes.
	useEffect(() => load(true), [load]);
	useOnChange(
		settled,
		useCallback(() => load(false), [load]),
	);

	// The team edits outside the app, so on return a note may have changed.
	useEffect(() => {
		const look = () => {
			if (document.visibilityState === "visible") load(false);
		};
		document.addEventListener("visibilitychange", look);
		return () => document.removeEventListener("visibilitychange", look);
	}, [load]);

	const order = state.kind === "loaded" ? state.order : null;
	const footballer = order?.footballer.name ?? "Nieznany piłkarz";
	const notes = readNotes(order?.notes ?? "");
	const size = order ? orderSize(order.clips.length, order.createdAt) : "";
	/** Whether the reel has a place: an account that takes none may have nothing to show there. */
	const hasReelPlace = Boolean(order && (order.reel || order.footballer.name !== null || own));

	return (
		<>
			<div className="-mx-3 grid grid-cols-[48px_minmax(0,1fr)_48px] items-center md:hidden">
				<button
					type="button"
					aria-label="Wróć do piłkarza"
					onClick={onBack}
					className="flex size-12 items-center justify-center"
				>
					<ChevronLeft aria-hidden className="size-7" />
				</button>
				<h1 className="text-center text-base font-semibold">{title}</h1>
			</div>

			{state.kind === "loading" && <p className="text-muted-foreground">Ładowanie…</p>}
			{state.kind === "missing" && <p role="alert">Nie ma takiego zamówienia.</p>}
			{state.kind === "failed" && (
				<div className="flex flex-col items-start gap-3">
					<p role="alert">Nie udało się pobrać zamówienia.</p>
					<Button
						variant="outline"
						className="h-11"
						onClick={() => {
							setState({ kind: "loading" });
							load(true);
						}}
					>
						Spróbuj ponownie
					</Button>
				</div>
			)}

			{order && (
				<>
					<button
						type="button"
						aria-label={`${footballer}, przejdź do piłkarza`}
						onClick={onBack}
						className="flex min-h-15 items-center gap-3 text-left md:hidden"
					>
						<span
							aria-hidden
							className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-[13px] font-medium"
						>
							{initials(footballer)}
						</span>
						<span className="flex min-w-0 flex-1 flex-col gap-0.5">
							<span className="truncate text-sm font-medium">{footballer}</span>
							<span className="truncate text-sm text-muted-foreground tabular-nums">{size}</span>
						</span>
						<ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
					</button>

					{stale && (
						<StaleNotice
							sticky={false}
							text="Nie udało się odświeżyć zamówienia. To, co widać, może być nieaktualne."
							retrying={retrying}
							onRetry={() => {
								setRetrying(true);
								load(true);
							}}
						/>
					)}

					{/* The columns follow the room here, which the side column takes from the window. */}
					<div className="@container">
						<div
							className={`flex flex-col gap-4 ${hasReelPlace ? "@min-[560px]:grid @min-[560px]:grid-cols-[auto_minmax(0,1fr)] @min-[560px]:items-start @min-[560px]:gap-6" : ""}`}
						>
							{/* Beside the rest, the reel is no wider than lets it and its buttons fit under the bar. */}
							<div className="min-w-0 [--reel-max:240px] lg:[--reel-max:340px] @min-[560px]:sticky @min-[560px]:top-0 @min-[560px]:w-[clamp(160px,calc((100dvh-172px)*9/16),var(--reel-max))]">
								<OrderReel
									order={order}
									stale={stale}
									upload={reel}
									input={reelInput}
									covered={covered}
									onCheck={(file) => onCheck(order, file)}
									onPreview={onPreviewReel}
									onChanged={() => load(false)}
									onRemovalAnswered={onRemovalAnswered}
									onRefused={onRefused}
								/>
							</div>

							<div className="flex min-w-0 flex-col gap-4">
								{order.notes && (
									<section className={`${PANEL} gap-1`}>
										<h2 className="text-sm font-medium">Uwagi do całej rolki</h2>
										{notes.text && (
											<p className="text-sm text-pretty wrap-anywhere whitespace-pre-line text-muted-foreground">
												{notes.text}
											</p>
										)}
										{notes.links.map((link, index) => (
											<a
												key={index}
												href={link.href}
												target="_blank"
												rel="noopener noreferrer"
												className="flex min-h-11 items-center gap-2 text-sm font-medium"
											>
												<LinkIcon aria-hidden className="size-4 shrink-0" />
												<span className="min-w-0 truncate">{link.text}</span>
											</a>
										))}
									</section>
								)}

								<section className={`${PANEL} gap-3`}>
									<div className="flex flex-wrap items-baseline justify-between gap-x-4">
										<h2 className="text-base font-medium">Klipy do tej rolki</h2>
										<span className="hidden text-sm text-muted-foreground tabular-nums md:inline">
											{size}
										</span>
									</div>
									<ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-4">
										{order.clips.map((clip) => (
											<li key={clip.id} className="flex min-w-0 gap-3">
												{clip.name === null ? (
													<span className="h-28 w-[63px] shrink-0 overflow-hidden rounded-md md:h-32 md:w-[72px]">
														<ClipPicture src={undefined} label="Tego klipu już nie ma" />
													</span>
												) : (
													<ClipRow
														uploading={uploading}
														footballerId={order.footballer.id}
														clipId={clip.id}
														name={clip.name}
														picture={clip.picture ?? undefined}
														note={clip.note}
														noteChangedAt={clip.noteChangedAt}
														onRefused={onRefused}
														onPreview={onPreview}
													/>
												)}
											</li>
										))}
									</ul>
								</section>
							</div>
						</div>
					</div>
				</>
			)}
		</>
	);
}

/** A clip that is still in the pool: its picture, its file's name and the ways to take both. */
function ClipRow({
	uploading,
	footballerId,
	clipId,
	name,
	picture,
	note,
	noteChangedAt,
	onRefused,
	onPreview,
}: {
	uploading: "clips" | "reel" | null;
	footballerId: string;
	clipId: string;
	name: string;
	picture: string | undefined;
	note: string;
	noteChangedAt: string | null;
	onRefused: (result: ApiResult<unknown>) => boolean;
	onPreview: (footballerId: string, clipId: string, name: string) => void;
}) {
	const [copied, setCopied] = useState<"yes" | "refused" | null>(null);
	const [fetching, setFetching] = useState(false);
	const [error, setError] = useState<string | null>(null);
	/** False once the order is closed: a link that arrives then starts nothing. */
	const shown = useRef(true);

	useEffect(() => {
		shown.current = true;
		return () => {
			shown.current = false;
		};
	}, []);

	useEffect(() => {
		if (copied !== "yes") return;
		const timer = setTimeout(() => setCopied(null), COPIED_MS);
		return () => clearTimeout(timer);
	}, [copied]);

	/** Straight from the tap: Safari refuses the clipboard after any waiting. */
	function copy() {
		const refused = () => setCopied("refused");
		try {
			navigator.clipboard.writeText(name).then(() => setCopied("yes"), refused);
		} catch {
			refused();
		}
	}

	async function download() {
		setFetching(true);
		setError(null);
		const result = await api<{ url: string }>(
			`/api/admin/footballers/${footballerId}/clips/${clipId}/download`,
		);
		if (!shown.current) return;
		setFetching(false);
		// The answer makes the browser save the file, so the page stays. A new tab opened after
		// waiting would be blocked by Safari.
		if (result.ok) window.location.assign(result.data.url);
		else if (result.status === 404) setError("Tego klipu już nie ma.");
		else if (!onRefused(result)) setError("Nie udało się pobrać klipu. Spróbuj ponownie.");
	}

	return (
		<>
			<button
				type="button"
				aria-label={`Podgląd: ${name}`}
				onClick={() => onPreview(footballerId, clipId, name)}
				className="h-28 w-[63px] shrink-0 overflow-hidden rounded-md bg-muted md:h-32 md:w-[72px]"
			>
				<ClipPicture src={picture} label="" />
			</button>
			<div className="flex min-w-0 flex-1 flex-col items-start gap-1">
				<button
					type="button"
					aria-label={`Kopiuj nazwę ${name}`}
					onClick={copy}
					className="relative flex min-h-11 w-full items-center gap-2 text-left"
				>
					<span className="min-w-0 text-sm font-medium break-all tabular-nums">{name}</span>
					<Copy aria-hidden className="size-4 shrink-0 text-muted-foreground" />
					{/* Over the row, not in it: a long name would wrap anew and move what is below. */}
					{copied === "yes" && (
						<span
							aria-hidden
							className="absolute top-1/2 right-0 -translate-y-1/2 rounded-md bg-secondary px-2 py-1 text-xs"
						>
							Skopiowano
						</span>
					)}
				</button>
				<span role="status" className="sr-only">
					{copied === "yes" ? "Skopiowano" : ""}
				</span>
				{copied === "refused" && (
					<>
						<p role="alert" className="text-sm text-destructive">
							Nie udało się skopiować. Zaznacz nazwę i skopiuj ręcznie.
						</p>
						<p className="max-w-full text-sm break-all tabular-nums select-text">{name}</p>
					</>
				)}
				{note && (
					<p className="w-full pb-1 text-sm text-pretty wrap-anywhere whitespace-pre-line text-muted-foreground">
						{note}
					</p>
				)}
				{noteChangedAt && (
					<p className="text-xs font-medium text-foreground">
						Zmieniona po wysłaniu, {sentAt(noteChangedAt)}
					</p>
				)}
				<Button
					variant="secondary"
					className="h-11"
					disabled={fetching || uploading !== null}
					onClick={() => void download()}
				>
					<Download aria-hidden />
					Pobierz
				</Button>
				{uploading && (
					<p className="text-sm text-muted-foreground">
						Najpierw dokończ wysyłanie {uploading === "reel" ? "rolki" : "klipów"}.
					</p>
				)}
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{error}
					</p>
				)}
			</div>
		</>
	);
}

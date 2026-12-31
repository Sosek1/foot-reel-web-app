// One order, with everything needed to assemble its reel outside the app. Never log a name or a
// link.
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, Copy, Download, Link as LinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, type AdminOrder, type ApiResult } from "@/lib/api";
import { linkParts, sentAt } from "@/lib/notes";
import { useOnChange } from "@/lib/use-on-change";
import type { ReelSending } from "@/lib/use-reel-upload";
import { clipsText } from "@/lib/watching";
import { ClipPicture } from "../footballer/ClipTile";
import { OrderReel } from "./OrderReel";

type State =
	| { kind: "loading" }
	| { kind: "failed" }
	| { kind: "missing" }
	| { kind: "loaded"; order: AdminOrder };

/** How long the word "Skopiowano" stays. */
const COPIED_MS = 1500;

export function AdminOrderScreen({
	orderId,
	uploading,
	reel,
	onLoaded,
	onCheck,
	onPreviewReel,
	onRefused,
	onRemovalAnswered,
	onPreview,
	onBack,
}: {
	orderId: string;
	/** What is on its way, which a download could stop. */
	uploading: "clips" | "reel" | null;
	reel: ReelSending;
	/** Each time the order was fetched: whether it has a reel. */
	onLoaded: (orderId: string, ready: boolean) => void;
	onCheck: (order: AdminOrder, file: File) => void;
	onPreviewReel: (reelId: string, name: string) => void;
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
	const newest = useRef(0);
	const { forget } = reel;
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
			if (result.ok) {
				setStale(false);
				setState({ kind: "loaded", order: result.data.order });
				onLoaded(orderId, result.data.order.reel !== null);
				// The order now says what arrived.
				forget();
			} else if (result.status === 404) setState({ kind: "missing" });
			else if (!(mayLeave && onRefused(result))) {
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
	const footballer = order?.footballer.name ?? (order ? "Nieznany piłkarz" : "Zamówienie");
	const parts = linkParts(order?.notes ?? "");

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
				<h1 className="text-center text-base font-semibold wrap-anywhere">{footballer}</h1>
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
					<div className="flex flex-col gap-0.5 text-center tabular-nums">
						<p className="text-2xl font-semibold tracking-tight">{clipsText(order.clips.length)}</p>
						<p className="text-sm text-muted-foreground">{sentAt(order.createdAt)}</p>
					</div>

					{stale && (
						<div className="flex flex-col items-start gap-3">
							<p role="alert">
								Nie udało się odświeżyć zamówienia. To, co widać, może być nieaktualne.
							</p>
							<Button variant="outline" className="h-11" onClick={() => load(true)}>
								Spróbuj ponownie
							</Button>
						</div>
					)}

					<OrderReel
						order={order}
						stale={stale}
						upload={reel}
						onCheck={(file) => onCheck(order, file)}
						onPreview={onPreviewReel}
						onChanged={() => load(false)}
						onRemovalAnswered={onRemovalAnswered}
						onRefused={onRefused}
					/>

					{order.notes && (
						<div className="flex flex-col gap-1">
							<h2 className="text-sm font-medium">Uwagi do całej rolki</h2>
							<p className="text-sm text-pretty wrap-anywhere whitespace-pre-line text-muted-foreground">
								{parts.map((part) => part.text).join("")}
							</p>
							{parts
								.filter((part) => part.href)
								.map((link, index) => (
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
						</div>
					)}

					<ul className="flex flex-col gap-4">
						{order.clips.map((clip) => (
							<li key={clip.id} className="flex gap-3">
								{clip.name === null ? (
									<span className="h-28 w-[63px] shrink-0 overflow-hidden rounded-md">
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
				className="h-28 w-[63px] shrink-0 overflow-hidden rounded-md bg-muted"
			>
				<ClipPicture src={picture} label="" />
			</button>
			<div className="flex min-w-0 flex-1 flex-col items-start gap-1">
				<div className="flex w-full items-start gap-1">
					<p className="min-w-0 flex-1 py-3 text-sm font-medium break-all tabular-nums select-text">
						{name}
					</p>
					<button
						type="button"
						aria-label={`Kopiuj nazwę ${name}`}
						onClick={copy}
						className="flex min-h-11 min-w-11 shrink-0 items-center justify-end gap-1.5 text-xs text-muted-foreground"
					>
						<span role="status">{copied === "yes" ? "Skopiowano" : ""}</span>
						<Copy aria-hidden className="size-5" />
					</button>
				</div>
				{copied === "refused" && (
					<p role="alert" className="text-sm text-destructive">
						Nie udało się skopiować. Zaznacz nazwę i skopiuj ręcznie.
					</p>
				)}
				{note && (
					<p className="-mt-2 w-full pb-1 text-sm text-pretty wrap-anywhere whitespace-pre-line text-muted-foreground">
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

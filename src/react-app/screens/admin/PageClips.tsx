// All of a footballer's clips at a glance, under four filters.
import { useCallback, useState } from "react";
import { Bookmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ApiResult, PoolClip } from "@/lib/api";
import { keepClipLinks } from "@/lib/keep-links";
import type { LibraryFilter } from "@/lib/library";
import { poolView, tileName } from "@/lib/pool-filters";
import type { ReelUpload } from "@/lib/reel-upload";
import { useFresh } from "@/lib/use-fresh";
import { useOnChange } from "@/lib/use-on-change";
import { ClipPicture, TileSigns } from "../footballer/ClipTile";
import { StaleNotice } from "./StaleNotice";

const FILTERS: [LibraryFilter, string][] = [
	["all", "Wszystkie"],
	["new", "Nowe"],
	["saved", "Zapisane"],
	["inReel", "W rolkach"],
];

export function PageClips({
	footballerId,
	version,
	ordersVersion,
	upload,
	orderOpen,
	onRefused,
	onPreview,
}: {
	footballerId: string;
	/** Grows when a clip may have gone or come, so that the list is fetched again. */
	version: number;
	/** Grows when a removal of a reel was answered. */
	ordersVersion: number;
	/** The state of the reel on its way, after each change of which one may have arrived. */
	upload: ReelUpload["state"] | null;
	/** One of the orders lies over the page. */
	orderOpen: boolean;
	/** Leaves the screen on 401 or 403, and then answers true. */
	onRefused: (result: ApiResult<unknown>) => boolean;
	onPreview: (clip: PoolClip) => void;
}) {
	const { state, refresh, retry } = useFresh<{ clips: PoolClip[] }>(
		`/api/admin/footballers/${footballerId}/clips`,
		onRefused,
		keepClipLinks,
	);
	useOnChange(version, refresh);
	// At the moments the page fetches its orders, so that a new order's clips are in reels too.
	useOnChange(
		orderOpen,
		useCallback(() => {
			if (!orderOpen) refresh();
		}, [orderOpen, refresh]),
	);
	useOnChange(upload, refresh);
	useOnChange(ordersVersion, refresh);
	const [chosen, setChosen] = useState<LibraryFilter>("all");
	const view = state.kind === "loaded" ? poolView(state.data.clips, chosen) : null;

	return (
		<>
			{/* A phone's tab already says "Klipy", so only the filters take room there. */}
			<div
				className={`md:flex md:flex-wrap md:items-center md:justify-between md:gap-x-3 ${view?.buttons ? "-my-2.5 md:-my-2" : "hidden"}`}
			>
				<h2 className="hidden text-base font-medium md:block">Klipy</h2>
				{view?.buttons && (
					<div
						role="group"
						aria-label="Pokaż klipy"
						className="-mx-4 flex gap-1 overflow-x-auto px-2.5 py-1.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:p-0"
					>
						{FILTERS.map(([id, label]) => (
							<button
								key={id}
								type="button"
								aria-pressed={view.filter === id}
								onClick={() => setChosen(id)}
								className="flex h-11 flex-none items-center rounded-full"
							>
								<span
									className={`flex h-8 items-center rounded-full px-2.5 text-sm whitespace-nowrap ${view.filter === id ? "bg-foreground text-background" : "bg-secondary text-foreground"}`}
								>
									{label}
								</span>
							</button>
						))}
					</div>
				)}
			</div>
			{state.kind === "loading" && <p className="text-muted-foreground">Ładowanie…</p>}
			{state.kind === "failed" && (
				<div className="flex flex-col items-start gap-3">
					<p role="alert">Nie udało się pobrać klipów.</p>
					<Button variant="outline" className="h-11" onClick={retry}>
						Spróbuj ponownie
					</Button>
				</div>
			)}
			{state.kind === "loaded" && state.stale && (
				<StaleNotice
					sticky={false}
					text="Nie udało się odświeżyć klipów. To, co widać, może być nieaktualne."
					retrying={state.retrying}
					onRetry={retry}
				/>
			)}
			{view?.empty && (
				<p className="px-4 py-6 text-center text-sm text-pretty text-muted-foreground">
					{view.empty}
				</p>
			)}
			{view && view.clips.length > 0 && (
				<ul aria-label="Klipy w puli" className="-mx-4 grid grid-cols-3 gap-0.5 md:mx-0 md:grid-cols-[repeat(auto-fill,minmax(112px,1fr))] md:gap-1 md:overflow-hidden md:rounded-lg">
					{view.clips.map((clip) => (
						<li key={clip.id} className="relative aspect-9/16 overflow-hidden bg-muted">
							<button
								type="button"
								aria-label={tileName(clip)}
								onClick={() => onPreview(clip)}
								className="absolute inset-0"
							>
								<span className={`absolute inset-0 ${clip.removedAt ? "opacity-40" : ""}`}>
									<ClipPicture src={clip.picture} label={clip.name} />
								</span>
							</button>
							{clip.marked && (
								<Bookmark
									aria-hidden
									className="pointer-events-none absolute top-[11px] right-[11px] size-5 fill-saved text-saved drop-shadow-md"
								/>
							)}
							{/* One column, so that the signs stand above the band whatever its height. */}
							<span
								aria-hidden
								className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-start"
							>
								<TileSigns
									used={clip.inReel}
									noted={Boolean(clip.note)}
									className={clip.removedAt ? "mx-2 mb-1" : "m-2"}
								/>
								{clip.removedAt && (
									<span className="line-clamp-2 self-stretch bg-black/75 px-1 py-0.5 text-center text-[11px] leading-tight text-white">
										Usunięty przez piłkarza
									</span>
								)}
							</span>
						</li>
					))}
				</ul>
			)}
		</>
	);
}

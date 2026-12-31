// Picking which saved clips go into the reel.
import { useState } from "react";
import { ChevronLeft, Circle, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { WatchableClip } from "@/lib/watching";
import { usedText, type ClipReel } from "@/lib/clip-reels";
import { ClipPicture, FilledTick, TileSigns } from "./ClipTile";

export function NewReel({
	clips,
	places,
	picked,
	reels,
	notes,
	gone,
	onToggle,
	onPickAll,
	onPreview,
	onContinue,
	onBack,
	onWatch,
}: {
	/** The saved clips, in the pool's order. */
	clips: WatchableClip[];
	/** Each clip's place in the pool, from 1. */
	places: ReadonlyMap<string, number>;
	picked: ReadonlySet<string>;
	/** Clip ID to the reels that hold it. */
	reels: ReadonlyMap<string, ClipReel[]>;
	/** Clip ID to note. */
	notes: ReadonlyMap<string, string>;
	/** A send found clips that are no longer there. */
	gone: boolean;
	onToggle: (clipId: string) => void;
	onPickAll: (clipIds: string[]) => void;
	onPreview: (clipId: string) => void;
	onContinue: () => void;
	onBack: () => void;
	onWatch: () => void;
}) {
	const all = clips.length > 0 && clips.every((clip) => picked.has(clip.id));
	const some = clips.some((clip) => picked.has(clip.id));
	/** The clip tapped last: only its tick grows in, not those already there on opening. */
	const [tapped, setTapped] = useState<string | null>(null);

	return (
		<div className="relative flex h-full flex-col">
			<div className="grid grid-cols-[92px_minmax(0,1fr)_92px] items-center px-1 pt-[max(4px,env(safe-area-inset-top))] pb-1">
				<button
					type="button"
					aria-label="Wróć"
					onClick={onBack}
					className="flex size-12 items-center justify-center"
				>
					<ChevronLeft aria-hidden className="size-7" />
				</button>
				<h1 className="text-center text-base font-semibold">Nowa rolka</h1>
				{clips.length > 0 && (
					<button
						type="button"
						className="min-h-12 justify-self-end px-3 text-sm font-medium"
						onClick={() => onPickAll(all ? [] : clips.map((clip) => clip.id))}
					>
						{all ? "Odznacz" : "Wszystkie"}
					</button>
				)}
			</div>

			{gone && (
				<p role="alert" className="px-4 py-2 text-center text-sm text-balance">
					Niektórych klipów już nie ma. Sprawdź wybór i wyślij ponownie.
				</p>
			)}

			{/* The foot lies over the grid: the padding keeps a focused button clear of it. */}
			<div className="min-h-0 flex-1 scroll-pb-[calc(max(16px,env(safe-area-inset-bottom))+72px)] overflow-y-auto overscroll-contain">
				{clips.length === 0 ? (
					<div className="flex h-full flex-col items-center justify-center gap-1.5 px-8 text-center">
						<h2 className="text-lg font-semibold tracking-tight">Nie masz zapisanych klipów</h2>
						<p className="text-sm text-pretty text-muted-foreground">
							Zapisz najlepsze podczas oglądania, a potem zrób z nich rolkę.
						</p>
						<Button className="mt-3.5 h-12 w-50" onClick={onWatch}>
							Oglądaj klipy
						</Button>
					</div>
				) : (
					<ul className="grid grid-cols-3 gap-0.5 pb-[calc(max(16px,env(safe-area-inset-bottom))+72px)]">
						{clips.map((clip) => {
							const chosen = picked.has(clip.id);
							const place = places.get(clip.id) ?? 0;
							const usedIn = reels.get(clip.id);
							return (
								<li key={clip.id} className="relative aspect-9/16 overflow-hidden bg-muted">
									<button
										type="button"
										aria-label={`Klip ${place}${usedIn ? `, ${usedText(usedIn).toLowerCase()}` : ""}${notes.has(clip.id) ? ", z notatką" : ""}`}
										aria-pressed={chosen}
										onClick={() => {
											setTapped(clip.id);
											onToggle(clip.id);
										}}
										className="absolute inset-0"
									>
										<ClipPicture src={clip.picture} label={`Klip ${place}`} />
										{some && !chosen && <span aria-hidden className="absolute inset-0 bg-black/45" />}
									</button>
									<span
										aria-hidden
										className="pointer-events-none absolute top-2.5 right-2.5 flex text-white drop-shadow-md"
									>
										{chosen ? (
											<FilledTick
												className={`size-6 ${tapped === clip.id ? "motion-safe:animate-pop" : ""}`}
											/>
										) : (
											<Circle className="size-6 fill-black/28" strokeWidth={1.5} />
										)}
									</span>
									<TileSigns
										used={Boolean(usedIn)}
										noted={notes.has(clip.id)}
										className="absolute bottom-[11px] left-2.5"
									/>
									<button
										type="button"
										aria-label={`Podgląd klipu ${place}`}
										onClick={() => onPreview(clip.id)}
										className="absolute right-0 bottom-0 flex size-11 items-center justify-center text-white drop-shadow-md"
									>
										<Play aria-hidden className="size-5 fill-current" />
									</button>
								</li>
							);
						})}
					</ul>
				)}
			</div>

			{clips.length > 0 && (
				// Over the grid, which shows through where this fades; only the button takes taps.
				<div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-background from-62% to-transparent px-4 pt-10 pb-[max(16px,env(safe-area-inset-bottom))]">
					{some ? (
						<Button className="pointer-events-auto h-12 w-full" onClick={onContinue}>
							Kontynuuj
						</Button>
					) : (
						<p className="flex min-h-12 items-center justify-center text-center text-sm font-medium text-balance">
							Wybierz klipy, które chcesz wysłać do montażu
						</p>
					)}
				</div>
			)}
		</div>
	);
}

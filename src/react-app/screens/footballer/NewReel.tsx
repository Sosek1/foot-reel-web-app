// Picking which saved clips go into the reel.
import { Check, ChevronLeft, Circle, Expand } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { WatchableClip } from "@/lib/watching";
import { ClipPicture, InReelBadge, NoteIcon } from "./ClipTile";

export function NewReel({
	clips,
	places,
	picked,
	inReel,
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
	inReel: ReadonlySet<string>;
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

	return (
		<div className="flex h-full flex-col">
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

			<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
				{clips.length === 0 ? (
					<div className="flex flex-col items-center gap-1.5 px-8 pt-36 text-center">
						<h2 className="text-lg font-semibold tracking-tight">Nie masz zapisanych klipów</h2>
						<p className="text-sm text-pretty text-muted-foreground">
							Zapisz najlepsze podczas oglądania, a potem zrób z nich rolkę.
						</p>
						<Button className="mt-3.5 h-12 w-50" onClick={onWatch}>
							Oglądaj klipy
						</Button>
					</div>
				) : (
					<ul className="grid grid-cols-3 gap-0.5">
						{clips.map((clip) => {
							const chosen = picked.has(clip.id);
							const place = places.get(clip.id) ?? 0;
							return (
								<li key={clip.id} className="relative aspect-9/16 overflow-hidden bg-muted">
									<button
										type="button"
										aria-label={`Klip ${place}${notes.has(clip.id) ? ", z notatką" : ""}`}
										aria-pressed={chosen}
										onClick={() => onToggle(clip.id)}
										className="absolute inset-0"
									>
										<ClipPicture src={clip.picture} label={`Klip ${place}`} />
										{chosen && <span aria-hidden className="absolute inset-0 bg-black/45" />}
									</button>
									<span
										aria-hidden
										className="pointer-events-none absolute top-2 right-2 flex text-white drop-shadow-md"
									>
										{chosen ? (
											<span className="flex size-6 items-center justify-center rounded-full bg-saved text-black">
												<Check className="size-4" strokeWidth={3} />
											</span>
										) : (
											<Circle className="size-6" />
										)}
									</span>
									{inReel.has(clip.id) && <InReelBadge className="absolute bottom-2 left-1.5" />}
									{notes.has(clip.id) && (
										<NoteIcon
											className={`absolute left-2 size-5 ${inReel.has(clip.id) ? "bottom-9" : "bottom-2"}`}
										/>
									)}
									<button
										type="button"
										aria-label={`Podgląd klipu ${place}`}
										onClick={() => onPreview(clip.id)}
										className="absolute right-0 bottom-0 flex size-11 items-center justify-center text-white drop-shadow-md"
									>
										<Expand aria-hidden className="size-5" />
									</button>
								</li>
							);
						})}
					</ul>
				)}
			</div>

			{clips.length > 0 && (
				<div className="border-t px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]">
					{clips.some((clip) => picked.has(clip.id)) ? (
						<Button className="h-12 w-full" onClick={onContinue}>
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

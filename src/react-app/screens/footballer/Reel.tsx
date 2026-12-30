// One sent order: its reel, the clips it is made of and the notes. It cannot be changed.
import type { ReactNode } from "react";
import { ChevronLeft, Link as LinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Order } from "@/lib/draft";
import { linkParts, sentDay } from "@/lib/notes";
import type { WatchableClip } from "@/lib/watching";
import { ClipPicture, NoteIcon } from "./ClipTile";
import { ReelInMaking } from "./ReelPlayer";

export function Reel({
	order,
	clips,
	listed,
	places,
	notes,
	player,
	saving,
	onPreview,
	onAnother,
	onBack,
}: {
	order: Order;
	clips: WatchableClip[];
	/** False while the list of clips is not known. */
	listed: boolean;
	places: ReadonlyMap<string, number>;
	/** Clip ID to note, as it is now. */
	notes: ReadonlyMap<string, string>;
	/** The reel, or null while there is none. */
	player: ReactNode;
	/** The buttons that save the reel, or nothing while there is none. */
	saving: ReactNode;
	onPreview: (clipId: string) => void;
	onAnother: () => void;
	onBack: () => void;
}) {
	const byId = new Map(clips.map((clip) => [clip.id, clip]));
	const parts = linkParts(order.notes);
	const links = parts.filter((part) => part.href);

	return (
		<div className="flex h-full flex-col">
			<div className="grid grid-cols-[48px_minmax(0,1fr)_48px] items-center px-1 pt-[max(4px,env(safe-area-inset-top))] pb-1">
				<button
					type="button"
					aria-label="Wróć do rolek"
					onClick={onBack}
					className="flex size-12 items-center justify-center"
				>
					<ChevronLeft aria-hidden className="size-7" />
				</button>
				<h1 className="text-center text-base font-semibold">Rolka z {sentDay(order.createdAt)}</h1>
			</div>

			<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
				<div className="flex min-h-full flex-col pb-[max(16px,env(safe-area-inset-bottom))]">
					<div className="px-4 pt-5 pb-7">
						{player ?? <ReelInMaking picture={byId.get(order.clipIds[0] ?? "")?.picture} />}
						{saving && <div className="mt-4">{saving}</div>}
					</div>
					<h2 className="px-4 pb-2.5 text-base font-semibold">Z tych klipów</h2>
					<ul className="flex shrink-0 gap-2 overflow-x-auto px-4 pb-7 [scrollbar-width:none]">
						{order.clipIds.map((id, index) => {
							const clip = byId.get(id);
							const place = places.get(id);
							// Without a place in the pool, a clip that is still here was removed from it.
							const label =
								place === undefined && clip
									? "Klip usunięty z biblioteki"
									: `Klip ${place ?? index + 1}`;
							return (
								<li key={id} className="relative h-[171px] w-24 shrink-0 overflow-hidden rounded-lg bg-muted">
									{clip ? (
										<>
											<button
												type="button"
												aria-label={`Podgląd: ${label}${notes.has(id) ? ", z notatką" : ""}`}
												onClick={() => onPreview(id)}
												className="absolute inset-0"
											>
												<ClipPicture src={clip.picture} label={label} />
											</button>
											{notes.has(id) && <NoteIcon className="absolute bottom-2 left-2 size-5" />}
										</>
									) : (
										<ClipPicture src={undefined} label={listed ? "Tego klipu już nie ma" : label} />
									)}
								</li>
							);
						})}
					</ul>
					{order.notes && (
						<div className="flex flex-col gap-1 px-4 pb-5">
							<h2 className="text-sm font-medium">Twoje uwagi</h2>
							<p className="text-sm text-pretty wrap-anywhere whitespace-pre-line text-muted-foreground">
								{parts.map((part) => part.text).join("")}
							</p>
							{links.map((link, index) => (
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
					<div className="mt-auto flex flex-col gap-2 px-4 pt-2 pb-2">
						<Button variant="secondary" className="h-12 w-full" onClick={onAnother}>
							Zrób kolejną rolkę
						</Button>
						<p className="text-center text-xs text-muted-foreground">
							Możesz użyć też tych samych klipów.
						</p>
					</div>
				</div>
			</div>
		</div>
	);
}

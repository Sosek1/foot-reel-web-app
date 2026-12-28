// One sent order. It cannot be changed, so everything here is read only.
import { ChevronLeft, Link as LinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Order } from "@/lib/draft";
import { linkParts, sentAt } from "@/lib/notes";
import { clipsText, type WatchableClip } from "@/lib/watching";
import { ClipPicture } from "./ClipTile";

export function Reel({
	order,
	clips,
	listed,
	places,
	onPreview,
	onAnother,
	onBack,
}: {
	order: Order;
	clips: WatchableClip[];
	/** False while the list of clips is not known. */
	listed: boolean;
	places: ReadonlyMap<string, number>;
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
				<h1 className="text-center text-base font-semibold">Rolka</h1>
			</div>

			<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(16px,env(safe-area-inset-bottom))]">
				<p className="px-4 py-3 text-center text-sm text-muted-foreground tabular-nums">
					{clipsText(order.clipIds.length)}, {sentAt(order.createdAt)}
				</p>
				{order.notes && (
					<div className="flex flex-col gap-1 px-4 pb-5 text-center">
						<h2 className="text-sm font-medium">Uwagi do całej rolki</h2>
						<p className="text-sm text-pretty wrap-anywhere whitespace-pre-line text-muted-foreground">
							{parts.map((part) => part.text).join("")}
						</p>
						{links.map((link, index) => (
							<a
								key={index}
								href={link.href}
								target="_blank"
								rel="noopener noreferrer"
								className="flex min-h-11 items-center justify-center gap-2 text-sm font-medium"
							>
								<LinkIcon aria-hidden className="size-4 shrink-0" />
								<span className="min-w-0 truncate">{link.text}</span>
							</a>
						))}
					</div>
				)}
				<ul className="grid grid-cols-3 gap-0.5">
					{order.clipIds.map((id, index) => {
						const clip = byId.get(id);
						const label = `Klip ${places.get(id) ?? index + 1}`;
						return (
							<li key={id} className="relative aspect-9/16 overflow-hidden bg-muted">
								{clip ? (
									<button
										type="button"
										aria-label={`Podgląd: ${label}`}
										onClick={() => onPreview(id)}
										className="absolute inset-0"
									>
										<ClipPicture src={clip.picture} label={label} />
									</button>
								) : (
									<ClipPicture src={undefined} label={listed ? "Tego klipu już nie ma" : label} />
								)}
							</li>
						);
					})}
				</ul>
				<div className="flex flex-col gap-2 px-4 pt-5 pb-2">
					<Button variant="secondary" className="h-12 w-full" onClick={onAnother}>
						Zrób kolejną rolkę
					</Button>
					<p className="text-center text-xs text-muted-foreground">
						Możesz użyć też tych samych klipów.
					</p>
				</div>
			</div>
		</div>
	);
}

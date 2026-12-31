// The "Klipy" tab: all of the footballer's clips, under four filters.
import { useLayoutEffect, useRef, type RefObject } from "react";
import { Bookmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usedText, type ClipReel } from "@/lib/clip-reels";
import { library, type LibraryFilter } from "@/lib/library";
import type { WatchableClip } from "@/lib/watching";
import { ClipPicture, TileSigns } from "./ClipTile";
import { NoList } from "./NoList";

const FILTERS: { id: LibraryFilter; label: string; counted: boolean }[] = [
	{ id: "new", label: "Nowe", counted: true },
	{ id: "saved", label: "Zapisane", counted: true },
	{ id: "inReel", label: "W rolkach", counted: true },
	{ id: "all", label: "Wszystkie", counted: false },
];

const EMPTY = {
	new: {
		title: "Nie ma nowych klipów",
		text: "Wszystko już obejrzane. Kolejne pojawią się tutaj po wgraniu.",
		action: "Pokaż wszystkie",
	},
	saved: {
		title: "Nie masz zapisanych klipów",
		text: "Zapisz najlepsze podczas oglądania, a potem zrób z nich rolkę.",
		action: "Oglądaj klipy",
	},
	inReel: {
		title: "Nic jeszcze nie poszło do rolki",
		text: "Klipy wysłane do montażu znajdziesz tutaj. Możesz użyć ich ponownie.",
		action: "Oglądaj klipy",
	},
};

function Empty({ title, text }: { title: string; text: string }) {
	return (
		<>
			<h2 className="text-lg font-semibold tracking-tight">{title}</h2>
			<p className="text-sm text-pretty text-muted-foreground">{text}</p>
		</>
	);
}

export function Library({
	clips,
	noList,
	onRetryList,
	places,
	watched,
	saved,
	reels,
	notes,
	filter,
	onFilter,
	scrollRef,
	onOpen,
	onMakeReel,
	onWatch,
}: {
	clips: WatchableClip[];
	/** Why there are no clips, or null when the list is known. */
	noList: "loading" | "failed" | null;
	onRetryList: () => void;
	/** Each clip's place in the pool, from 1. */
	places: ReadonlyMap<string, number>;
	watched: ReadonlySet<string>;
	saved: ReadonlySet<string>;
	/** Clip ID to the reels that hold it. */
	reels: ReadonlyMap<string, ClipReel[]>;
	/** Clip ID to note. */
	notes: ReadonlyMap<string, string>;
	filter: LibraryFilter;
	onFilter: (filter: LibraryFilter) => void;
	/** How far down the grid was, kept by the caller while this tab is away. */
	scrollRef: RefObject<number>;
	onOpen: (clipId: string) => void;
	onMakeReel: () => void;
	onWatch: () => void;
}) {
	const box = useRef<HTMLDivElement>(null);
	const shown = library(clips, { watched, saved, inReel: new Set(reels.keys()) });
	const listed = noList === null;

	// Only once there is something to scroll. A shorter grid stops at its end by itself.
	useLayoutEffect(() => {
		if (listed && box.current) box.current.scrollTop = scrollRef.current;
	}, [listed, scrollRef]);

	function choose(next: LibraryFilter) {
		if (next === filter) return;
		scrollRef.current = 0;
		if (box.current) box.current.scrollTop = 0;
		onFilter(next);
	}

	return (
		<div className="flex h-full flex-col">
			<div className="flex min-h-13 items-center justify-between gap-3 px-4 pt-[max(4px,env(safe-area-inset-top))] pb-1">
				<h1 className="text-xl font-semibold tracking-tight">Klipy</h1>
				{listed && clips.length > 0 && (
					<button type="button" onClick={onMakeReel} className="flex h-11 items-center">
						<span className="flex h-8 items-center rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground">
							Zrób rolkę
						</span>
					</button>
				)}
			</div>

			{listed && (
				<div className="flex justify-between border-y px-2.5 min-[380px]:px-4">
					{FILTERS.map(({ id, label, counted }) => (
						<button
							key={id}
							type="button"
							aria-pressed={filter === id}
							onClick={() => choose(id)}
							className={`min-h-11 text-sm font-medium whitespace-nowrap tabular-nums ${
								filter === id
									? "text-foreground shadow-[inset_0_-1.5px_0_currentColor]"
									: "text-muted-foreground"
							}`}
						>
							{counted ? `${label} ${shown[id].length}` : label}
						</button>
					))}
				</div>
			)}

			<div
				ref={box}
				onScroll={(event) => {
					if (listed) scrollRef.current = event.currentTarget.scrollTop;
				}}
				className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-(--above-menu)"
			>
				{noList ? (
					<NoList failed={noList === "failed"} onRetry={onRetryList} />
				) : shown[filter].length === 0 ? (
					<div className="flex h-full flex-col items-center justify-center gap-1.5 px-8 text-center">
						{clips.length === 0 || filter === "all" ? (
							<Empty
								title="Nie masz teraz żadnych klipów"
								text="Nowe pojawią się tutaj po wgraniu."
							/>
						) : (
							<>
								<Empty {...EMPTY[filter]} />
								<Button
									variant="ghost"
									className="h-11 px-4"
									onClick={() => (filter === "new" ? choose("all") : onWatch())}
								>
									{EMPTY[filter].action}
								</Button>
							</>
						)}
					</div>
				) : (
					<ul className="grid grid-cols-3 gap-0.5">
						{shown[filter].map((clip) => {
							const place = places.get(clip.id) ?? 0;
							const isSaved = saved.has(clip.id);
							const usedIn = reels.get(clip.id);
							const noted = notes.has(clip.id);
							return (
								<li key={clip.id} className="relative aspect-9/16 overflow-hidden bg-muted">
									<button
										type="button"
										aria-label={`Klip ${place}${isSaved ? ", zapisany" : ""}${usedIn ? `, ${usedText(usedIn).toLowerCase()}` : ""}${noted ? ", z notatką" : ""}`}
										onClick={() => onOpen(clip.id)}
										className="absolute inset-0"
									>
										<ClipPicture src={clip.picture} label={`Klip ${place}`} />
									</button>
									{isSaved && (
										<Bookmark
											aria-hidden
											className="pointer-events-none absolute top-[11px] right-[11px] size-5 fill-saved text-saved drop-shadow-md"
										/>
									)}
									<TileSigns used={Boolean(usedIn)} noted={noted} className="absolute bottom-2 left-2" />
								</li>
							);
						})}
					</ul>
				)}
			</div>
		</div>
	);
}

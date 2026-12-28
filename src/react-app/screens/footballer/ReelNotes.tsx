// The last step before sending: the picked clips and what the reel should be like.
import { useEffect, useState } from "react";
import { ChevronLeft, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { DraftSnapshot } from "@/lib/draft";
import { toSendText, type WatchableClip } from "@/lib/watching";
import { ClipPicture } from "./ClipTile";

const MAX_NOTES = 1000;

/** The part of the screen the phone's keyboard leaves visible. */
function useVisibleArea() {
	const [area, setArea] = useState<{ top: number; height: number }>();
	useEffect(() => {
		const view = window.visualViewport;
		if (!view) return;
		const measure = () => setArea({ top: view.offsetTop, height: view.height });
		measure();
		view.addEventListener("resize", measure);
		view.addEventListener("scroll", measure);
		return () => {
			view.removeEventListener("resize", measure);
			view.removeEventListener("scroll", measure);
		};
	}, []);
	return area;
}

export function ReelNotes({
	clips,
	places,
	draft,
	onNotes,
	onSend,
	onBack,
}: {
	/** The picked clips. */
	clips: WatchableClip[];
	places: ReadonlyMap<string, number>;
	draft: DraftSnapshot;
	onNotes: (notes: string) => void;
	onSend: () => void;
	onBack: () => void;
}) {
	const area = useVisibleArea();
	const sending = draft.status === "sending";
	const problem = draft.status === "offline" || draft.status === "failed";

	return (
		<div className="relative flex h-full flex-col" style={area}>
			<div className="grid grid-cols-[48px_minmax(0,1fr)_48px] items-center px-1 pt-[max(4px,env(safe-area-inset-top))] pb-1">
				<button
					type="button"
					aria-label="Wróć do wyboru klipów"
					disabled={sending}
					onClick={onBack}
					className="flex size-12 items-center justify-center disabled:opacity-40"
				>
					<ChevronLeft aria-hidden className="size-7" />
				</button>
				<h1 className="text-center text-base font-semibold">Nowa rolka</h1>
			</div>

			<div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain pt-2 pb-6">
				<div className="flex flex-col gap-2">
					<div aria-hidden className="flex shrink-0 gap-1 overflow-x-auto px-4 [scrollbar-width:none]">
						{clips.map((clip) => (
							<span key={clip.id} className="h-24 w-13.5 shrink-0 overflow-hidden rounded-md bg-muted">
								<ClipPicture src={clip.picture} label={`Klip ${places.get(clip.id)}`} />
							</span>
						))}
					</div>
					<p className="px-4 text-sm text-muted-foreground tabular-nums">{toSendText(clips.length)}</p>
				</div>
				<div className="flex flex-col gap-4 px-4">
					<div className="flex flex-col gap-1.5">
						<h2 id="reel-notes" className="text-2xl font-semibold tracking-tight text-balance">
							Jaka ma być ta rolka?
						</h2>
						<p className="text-sm text-pretty text-muted-foreground">
							Napisz, na czym Ci zależy. Możesz też wkleić link do rolki, która Ci się podoba.
						</p>
					</div>
					<Textarea
						aria-labelledby="reel-notes"
						placeholder="Na przykład: szybkie tempo, na początek gol. Coś jak https://…"
						maxLength={MAX_NOTES}
						value={draft.notes}
						disabled={sending}
						onChange={(event) => onNotes(event.target.value)}
						className="h-42 shrink-0"
					/>
				</div>
			</div>

			<div className="flex flex-col gap-3 px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]">
				{problem ? (
					<p role="alert" className="text-center text-sm text-balance">
						{draft.status === "offline" ? (
							<>
								<span className="font-medium text-destructive">Brak internetu.</span> Klipy i uwagi są
								zapisane.
							</>
						) : (
							<span className="font-medium text-destructive">Nie udało się wysłać.</span>
						)}
					</p>
				) : (
					<p className="text-center text-sm text-balance text-muted-foreground">
						Po wysłaniu nie zmienisz już klipów ani uwag.
					</p>
				)}
				<Button className="h-12 w-full" disabled={sending || clips.length === 0} onClick={onSend}>
					{sending && <LoaderCircle aria-hidden className="animate-spin" />}
					{sending ? "Wysyłanie…" : problem ? "Spróbuj ponownie" : "Wyślij do montażu"}
				</Button>
			</div>
		</div>
	);
}

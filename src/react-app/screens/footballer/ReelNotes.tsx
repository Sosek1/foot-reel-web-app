// The last step before sending: the picked clips and what the reel should be like.
import { ChevronLeft, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { DraftSnapshot } from "@/lib/draft";
import { useVisibleArea } from "@/lib/use-visible-area";
import { toSendText, type WatchableClip } from "@/lib/watching";
import { ClipPicture, NoteIcon } from "./ClipTile";

const MAX_NOTES = 1000;

export function ReelNotes({
	clips,
	places,
	notes,
	draft,
	onNotes,
	onSend,
	onBack,
}: {
	/** The picked clips. */
	clips: WatchableClip[];
	places: ReadonlyMap<string, number>;
	/** Clip ID to note. */
	notes: ReadonlyMap<string, string>;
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
				{/* The pictures give way before anything else does. */}
				<div className="flex min-h-[138px] flex-[0_1_248px] flex-col gap-2">
					<div aria-hidden className="flex min-h-0 flex-1 gap-2 overflow-x-auto overflow-y-hidden px-4 [scrollbar-width:none]">
						{clips.map((clip) => (
							<span
								key={clip.id}
								className="relative aspect-9/16 h-full shrink-0 overflow-hidden rounded-[10px] bg-muted"
							>
								<ClipPicture src={clip.picture} label={`Klip ${places.get(clip.id)}`} />
								{notes.has(clip.id) && <NoteIcon className="absolute bottom-2.5 left-2.5 size-4.5" />}
							</span>
						))}
					</div>
					<p className="px-4 text-sm text-muted-foreground tabular-nums">{toSendText(clips.length)}</p>
				</div>
				<div className="flex shrink-0 flex-col gap-4 px-4">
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
						<span className="font-medium text-destructive">
							{draft.status === "offline" ? "Brak internetu." : "Nie udało się wysłać."}
						</span>{" "}
						Klipy i uwagi są zapisane.
					</p>
				) : (
					<p className="text-center text-sm text-balance text-muted-foreground">
						Po wysłaniu nie zmienisz już klipów ani uwag do całej rolki. Uwagi do klipów możesz
						zmienić.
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

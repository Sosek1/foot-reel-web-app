// What stands in the place of a removed clip, in the player and in the preview.
import type { Ref } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { failureText, type RemovalFailure } from "@/lib/clip-removals";

/** What a screen needs to remove a clip and to undo it. */
export type Removal = {
	/** Confirmed by the server. */
	removed: ReadonlySet<string>;
	/** Changes whose answer has not come. */
	pending: ReadonlySet<string>;
	/** The server answered that the clip is no longer there. */
	gone: ReadonlySet<string>;
	/** A failed attempt on the clip that is on screen. */
	failure: RemovalFailure | null;
	set: (clipId: string, removed: boolean) => void;
	clearFailure: () => void;
};

export function RemovedClip({
	clipId,
	inReel,
	removal,
	undoRef,
}: {
	clipId: string;
	inReel: boolean;
	removal: Removal;
	undoRef: Ref<HTMLButtonElement>;
}) {
	const gone = removal.gone.has(clipId);
	const pending = removal.pending.has(clipId);
	const failure = removal.failure?.clipId === clipId && removal.failure.undo;

	return (
		<div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 px-12 text-center text-white">
			{gone ? (
				<p role="alert" className="text-base font-medium">
					Tego klipu już nie ma.
				</p>
			) : (
				<>
					<div role="status" className="flex flex-col gap-1">
						<p className="text-base font-medium">Klip usunięty</p>
						{inReel && <p className="text-sm text-white/75">W wysłanej rolce zostaje.</p>}
					</div>
					<Button
						ref={undoRef}
						variant="secondary"
						className="pointer-events-auto h-12 min-w-32 px-6"
						disabled={pending}
						onClick={(event) => {
							event.stopPropagation();
							removal.set(clipId, false);
						}}
					>
						{pending && <LoaderCircle aria-hidden className="animate-spin" />}
						Cofnij
					</Button>
					{failure && removal.failure && (
						<p role="alert" className="text-sm">
							{failureText(removal.failure)}
						</p>
					)}
				</>
			)}
		</div>
	);
}

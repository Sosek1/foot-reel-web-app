import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import type { ReelUpload } from "@/lib/reel-upload";

function reelText(state: ReelUpload["state"]) {
	if (state === "publishing") return "Rolka jest właśnie wysyłana do piłkarza.";
	if (state === "unclear") return "Jeśli już dotarła do piłkarza, zostanie u niego.";
	return "Nie trafi do piłkarza.";
}

/** Asks before what was not sent is taken back. */
export function DiscardDialog({
	clips,
	unclear,
	reel,
	onDiscard,
	onClose,
}: {
	/** Clips' files are at stake. */
	clips: boolean;
	/** Some of the files may have reached the footballer, and those stay with them. */
	unclear: boolean;
	/** The reel's state, when it is at stake. */
	reel: ReelUpload["state"] | null;
	onDiscard: () => void;
	onClose: () => void;
}) {
	const clipsText = unclear
		? "Te, które już dotarły do piłkarza, zostaną w jego klipach. Reszta do niego nie trafi."
		: "Nie trafią do piłkarza.";

	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>
						{!reel
							? "Porzucić niewysłane pliki?"
							: clips
								? "Porzucić niewysłane pliki i rolkę?"
								: "Porzucić wgrywanie rolki?"}
					</DialogTitle>
					<DialogDescription>
						{!reel
							? clipsText
							: clips
								? `Pliki: ${clipsText} Rolka: ${reelText(reel)}`
								: reelText(reel)}
					</DialogDescription>
				</DialogHeader>
				<Button
					variant="destructive"
					className="h-11 text-base"
					disabled={reel === "publishing"}
					onClick={onDiscard}
				>
					Porzuć
				</Button>
				<Button className="h-11 text-base" onClick={onClose}>
					Zostań
				</Button>
			</DialogContent>
		</Dialog>
	);
}

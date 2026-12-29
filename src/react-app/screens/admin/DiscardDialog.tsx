import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";

/** Asks before files that were not sent are taken back. */
export function DiscardDialog({
	onDiscard,
	onClose,
}: {
	onDiscard: () => void;
	onClose: () => void;
}) {
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>Porzucić niewysłane pliki?</DialogTitle>
					<DialogDescription>Nie trafią do piłkarza.</DialogDescription>
				</DialogHeader>
				<Button variant="destructive" className="h-11 text-base" onClick={onDiscard}>
					Porzuć
				</Button>
				<Button className="h-11 text-base" onClick={onClose}>
					Zostań
				</Button>
			</DialogContent>
		</Dialog>
	);
}

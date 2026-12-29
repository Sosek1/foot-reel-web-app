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
	unclear,
	onDiscard,
	onClose,
}: {
	/** Some of the files may have reached the footballer, and those stay with them. */
	unclear: boolean;
	onDiscard: () => void;
	onClose: () => void;
}) {
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>Porzucić niewysłane pliki?</DialogTitle>
					<DialogDescription>
						{unclear
							? "Te, które już dotarły do piłkarza, zostaną w jego klipach. Reszta do niego nie trafi."
							: "Nie trafią do piłkarza."}
					</DialogDescription>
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

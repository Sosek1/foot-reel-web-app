import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { api, type ApiResult } from "@/lib/api";

/** Asks first, because a removed reel cannot be brought back. */
export function DeleteReelDialog({
	orderId,
	reelId,
	footballerName,
	onRefused,
	onAnswered,
	onClose,
}: {
	orderId: string;
	reelId: string;
	footballerName: string;
	onRefused: (result: ApiResult<unknown>) => boolean;
	/** Whatever the answer, and also when it comes after the dialog is gone. */
	onAnswered: () => void;
	/** After removing too. */
	onClose: () => void;
}) {
	const [sending, setSending] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const busy = useRef(false);

	async function remove() {
		if (busy.current) return;
		busy.current = true;
		setSending(true);
		setError(null);
		const result = await api<null>(
			`/api/admin/orders/${orderId}/reel/${reelId}`,
			undefined,
			"DELETE",
		);
		busy.current = false;
		setSending(false);
		onAnswered();
		if (result.ok) onClose();
		else if (!onRefused(result)) {
			// Removing again is safe whatever happened.
			setError("Nie wiemy, czy rolka została usunięta. Spróbuj ponownie.");
		}
	}

	return (
		<Dialog open onOpenChange={(open) => !open && !sending && onClose()}>
			<DialogContent showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>Usunąć rolkę?</DialogTitle>
					<DialogDescription className="wrap-anywhere">
						{footballerName} przestanie ją widzieć, a zamówienie wróci do „W montażu”. Tego nie da
						się cofnąć.
					</DialogDescription>
				</DialogHeader>
				{error && (
					<p role="alert" className="text-destructive">
						{error}
					</p>
				)}
				<Button
					variant="destructive"
					className="h-11 text-base"
					disabled={sending}
					onClick={() => void remove()}
				>
					{sending ? "Usuwam…" : "Usuń rolkę"}
				</Button>
				<Button variant="outline" className="h-11 text-base" disabled={sending} onClick={onClose}>
					Anuluj
				</Button>
			</DialogContent>
		</Dialog>
	);
}

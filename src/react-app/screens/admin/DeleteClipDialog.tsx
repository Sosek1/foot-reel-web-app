import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { api, type ApiResult, type Clip } from "@/lib/api";

/** Asks first, because a deleted clip cannot be brought back. */
export function DeleteClipDialog({
	clip,
	footballerName,
	clipsPath,
	onDeleted,
	onRefused,
	onClose,
}: {
	clip: Clip;
	footballerName: string;
	clipsPath: string;
	onDeleted: () => void;
	onRefused: (result: ApiResult<unknown>) => boolean;
	onClose: () => void;
}) {
	const [sending, setSending] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [ordered, setOrdered] = useState(false);
	const busy = useRef(false);

	async function remove() {
		if (busy.current) return;
		busy.current = true;
		setSending(true);
		setError(null);
		const result = await api<null>(`${clipsPath}/${clip.id}`, undefined, "DELETE");
		busy.current = false;
		setSending(false);
		if (result.ok) onDeleted();
		else if (result.error === "ordered") setOrdered(true);
		else if (!onRefused(result)) {
			// Deleting again is safe whatever happened.
			setError("Nie wiemy, czy klip został usunięty. Spróbuj ponownie.");
		}
	}

	return (
		<Dialog open onOpenChange={(open) => !open && !sending && onClose()}>
			<DialogContent showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>Usunąć klip?</DialogTitle>
					<DialogDescription className="wrap-anywhere">
						{clip.name} z puli: {footballerName}. Tego nie da się cofnąć.
					</DialogDescription>
				</DialogHeader>
				{ordered ? (
					<>
						<p role="alert">Tego klipu nie można usunąć, bo piłkarz wysłał go do montażu.</p>
						<Button variant="outline" className="h-11 text-base" onClick={onClose}>
							Zamknij
						</Button>
					</>
				) : (
					<>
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
							{sending ? "Usuwam…" : "Usuń klip"}
						</Button>
						<Button variant="outline" className="h-11 text-base" disabled={sending} onClick={onClose}>
							Anuluj
						</Button>
					</>
				)}
			</DialogContent>
		</Dialog>
	);
}

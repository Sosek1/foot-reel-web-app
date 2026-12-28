import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { api, isUnclear, type ApiResult, type Footballer } from "@/lib/api";

/** Asks before replacing a password, because the old one stops working. */
export function NewPasswordDialog({
	footballer,
	onReplaced,
	onRefused,
	onClose,
}: {
	footballer: Footballer;
	onReplaced: (password: string) => void;
	onRefused: (result: ApiResult<unknown>) => boolean;
	onClose: () => void;
}) {
	const [sending, setSending] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const busy = useRef(false);

	async function replace() {
		if (busy.current) return;
		busy.current = true;
		setSending(true);
		setError(null);
		const result = await api<{ password: string }>(
			`/api/admin/footballers/${footballer.id}/password`,
			undefined,
			"POST",
		);
		busy.current = false;
		setSending(false);
		if (result.ok) onReplaced(result.data.password);
		else if (onRefused(result)) return;
		else if (isUnclear(result)) {
			setError("Nie wiemy, czy hasło się zmieniło. Spróbuj ponownie, aby ustawić nowe.");
		} else setError("Tego konta nie da się już zmienić. Odśwież stronę.");
	}

	return (
		<Dialog open onOpenChange={(open) => !open && !sending && onClose()}>
			<DialogContent showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>Nowe hasło dla: {footballer.name}</DialogTitle>
					<DialogDescription>Stare hasło przestanie działać.</DialogDescription>
				</DialogHeader>
				{error && (
					<p role="alert" className="text-destructive">
						{error}
					</p>
				)}
				<Button className="h-11 text-base" disabled={sending} onClick={() => void replace()}>
					{sending ? "Ustawiam…" : "Ustaw nowe hasło"}
				</Button>
				<Button variant="outline" className="h-11 text-base" disabled={sending} onClick={onClose}>
					Anuluj
				</Button>
			</DialogContent>
		</Dialog>
	);
}

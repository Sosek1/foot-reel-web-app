import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, isUnclear, type ApiResult, type Footballer } from "@/lib/api";

export type Created = { footballer: Footballer; password: string };

export function AddFootballerDialog({
	onCreated,
	onUnclear,
	onRefused,
	onClose,
}: {
	onCreated: (created: Created) => void;
	onUnclear: () => void;
	onRefused: (result: ApiResult<unknown>) => boolean;
	onClose: () => void;
}) {
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [sending, setSending] = useState(false);
	const [error, setError] = useState<{ field: "email" | "form"; text: string } | null>(null);
	// State updates too late to stop a second tap.
	const busy = useRef(false);

	async function submit(event: FormEvent) {
		event.preventDefault();
		if (busy.current) return;
		busy.current = true;
		setSending(true);
		setError(null);
		const result = await api<Created>("/api/admin/footballers", { name, email }, "POST");
		busy.current = false;
		setSending(false);
		if (result.ok) onCreated(result.data);
		else if (onRefused(result)) return;
		else if (isUnclear(result)) onUnclear();
		else if (result.error === "email_taken") {
			setError({ field: "email", text: "Konto z tym adresem już istnieje." });
		} else setError({ field: "form", text: "Sprawdź imię i adres e-mail." });
	}

	return (
		<Dialog open onOpenChange={(open) => !open && !sending && onClose()}>
			<DialogContent showCloseButton={false} aria-describedby={undefined}>
				<DialogHeader>
					<DialogTitle>Dodaj piłkarza</DialogTitle>
				</DialogHeader>
				<form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
					<div className="flex flex-col gap-2">
						<Label htmlFor="name">Imię i nazwisko</Label>
						<Input
							id="name"
							required
							maxLength={80}
							autoComplete="off"
							className="h-11 md:text-base"
							value={name}
							onChange={(event) => setName(event.target.value)}
						/>
					</div>
					<div className="flex flex-col gap-2">
						<Label htmlFor="new-email">E-mail piłkarza</Label>
						<Input
							id="new-email"
							type="email"
							required
							autoComplete="off"
							autoCapitalize="none"
							className="h-11 md:text-base"
							aria-invalid={error?.field === "email"}
							aria-describedby={error?.field === "email" ? "new-email-error" : undefined}
							value={email}
							onChange={(event) => setEmail(event.target.value)}
						/>
						{error?.field === "email" && (
							<p id="new-email-error" role="alert" className="text-destructive">
								{error.text}
							</p>
						)}
					</div>
					{error?.field === "form" && (
						<p role="alert" className="text-destructive">
							{error.text}
						</p>
					)}
					<Button type="submit" className="h-11 text-base" disabled={sending}>
						{sending ? "Dodaję…" : "Dodaj"}
					</Button>
					<Button
						type="button"
						variant="outline"
						className="h-11 text-base"
						disabled={sending}
						onClick={onClose}
					>
						Anuluj
					</Button>
				</form>
			</DialogContent>
		</Dialog>
	);
}

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";

export type Credentials = { email: string; password: string };

/** A password cannot be read again, so only this dialog's own button closes it. */
export function PasswordDialog({
	credentials,
	onClose,
}: {
	credentials: Credentials;
	onClose: () => void;
}) {
	const [copied, setCopied] = useState<"yes" | "failed" | null>(null);

	async function copy() {
		try {
			await navigator.clipboard.writeText(credentials.password);
			setCopied("yes");
		} catch {
			setCopied("failed");
		}
	}

	return (
		<Dialog open>
			<DialogContent
				showCloseButton={false}
				onEscapeKeyDown={(event) => event.preventDefault()}
				onInteractOutside={(event) => event.preventDefault()}
			>
				<DialogHeader>
					<DialogTitle>Hasło do przekazania</DialogTitle>
					<DialogDescription className="break-all">{credentials.email}</DialogDescription>
				</DialogHeader>
				<p className="rounded-lg bg-muted p-3 text-center font-mono text-xl select-all">
					{credentials.password}
				</p>
				<p>Zapisz je teraz. Nie pokażemy go ponownie.</p>
				<p role="status" className="empty:hidden">
					{copied === "yes" && "Skopiowano."}
					{copied === "failed" && "Nie udało się skopiować. Zaznacz hasło i skopiuj ręcznie."}
				</p>
				<Button className="h-11 text-base" onClick={() => void copy()}>
					Kopiuj hasło
				</Button>
				<Button variant="outline" className="h-11 text-base" onClick={onClose}>
					Zamknij
				</Button>
			</DialogContent>
		</Dialog>
	);
}

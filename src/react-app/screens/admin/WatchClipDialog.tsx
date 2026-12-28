import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { api, type ApiResult, type Clip } from "@/lib/api";

export function WatchClipDialog({
	clip,
	clipsPath,
	onRefused,
	onClose,
}: {
	clip: Clip;
	clipsPath: string;
	onRefused: (result: ApiResult<unknown>) => boolean;
	onClose: () => void;
}) {
	const [url, setUrl] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let gone = false;
		void api<{ url: string }>(`${clipsPath}/${clip.id}/link`).then((result) => {
			if (gone) return;
			if (result.ok) setUrl(result.data.url);
			else if (!onRefused(result)) {
				setError(
					result.status === 404
						? "Tego klipu już nie ma."
						: "Nie udało się otworzyć klipu. Spróbuj ponownie.",
				);
			}
		});
		return () => {
			gone = true;
		};
	}, [clip.id, clipsPath, onRefused]);

	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent showCloseButton={false}>
				<DialogHeader>
					<DialogTitle className="wrap-anywhere">{clip.name}</DialogTitle>
					<DialogDescription className="sr-only">Podgląd klipu</DialogDescription>
				</DialogHeader>
				{error && (
					<p role="alert" className="text-destructive">
						{error}
					</p>
				)}
				{!error && !url && <p className="text-muted-foreground">Ładowanie…</p>}
				{!error && url && (
					<video
						src={url}
						controls
						playsInline
						// The screen's height less the dialog's title and button, for a vertical clip.
						className="max-h-[calc(100dvh-12rem)] w-full rounded-lg bg-black"
						onError={() => setError("Nie da się odtworzyć tego klipu.")}
					/>
				)}
				<Button variant="outline" className="h-11 text-base" onClick={onClose}>
					Zamknij
				</Button>
			</DialogContent>
		</Dialog>
	);
}

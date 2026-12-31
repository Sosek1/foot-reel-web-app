import { Button } from "@/components/ui/button";

/** Over data that a refresh could not renew. Stays in sight: the list may be far down. */
export function StaleNotice({
	text,
	retrying,
	onRetry,
}: {
	text: string;
	retrying: boolean;
	onRetry: () => void;
}) {
	return (
		<div className="sticky top-[env(safe-area-inset-top)] z-10 -mx-4 flex flex-col items-start gap-3 bg-background px-4 py-2">
			<p role="alert">{text}</p>
			<Button variant="outline" className="h-11" disabled={retrying} onClick={onRetry}>
				{retrying ? "Odświeżam…" : "Spróbuj ponownie"}
			</Button>
		</div>
	);
}

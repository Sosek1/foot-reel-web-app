import { Button } from "@/components/ui/button";

/** Over data that a refresh could not renew. Stays in sight: the list may be far down. */
export function StaleNotice({
	text,
	retrying,
	onRetry,
	sticky = true,
}: {
	text: string;
	retrying: boolean;
	onRetry: () => void;
	/** Not where it would cover something that stays in sight itself. */
	sticky?: boolean;
}) {
	return (
		<div
			className={`-mx-4 flex flex-col items-start gap-3 px-4 py-2 ${sticky ? "sticky top-[env(safe-area-inset-top)] z-10 bg-background" : ""}`}
		>
			<p role="alert">{text}</p>
			<Button variant="outline" className="h-11" disabled={retrying} onClick={onRetry}>
				{retrying ? "Odświeżam…" : "Spróbuj ponownie"}
			</Button>
		</div>
	);
}

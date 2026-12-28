// In place of anything that needs the list of clips, until there is one.
import { ChevronLeft, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export function NoList({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
	if (!failed) {
		return (
			<div role="status" aria-label="Wczytuję klipy" className="flex justify-center py-8">
				<LoaderCircle aria-hidden className="size-8 animate-spin" />
			</div>
		);
	}
	return (
		<div className="flex flex-col items-center gap-3 px-8 py-8 text-center">
			<p role="alert">Nie udało się pobrać klipów.</p>
			<Button variant="secondary" className="h-12 px-6" onClick={onRetry}>
				Spróbuj ponownie
			</Button>
		</div>
	);
}

/** The same as a step of the new reel. The picks and notes wait on the phone. */
export function NewReelNoList({
	failed,
	onRetry,
	onBack,
}: {
	failed: boolean;
	onRetry: () => void;
	onBack: () => void;
}) {
	return (
		<div className="flex h-full flex-col">
			<div className="grid grid-cols-[48px_minmax(0,1fr)_48px] items-center px-1 pt-[max(4px,env(safe-area-inset-top))] pb-1">
				<button
					type="button"
					aria-label="Wróć"
					onClick={onBack}
					className="flex size-12 items-center justify-center"
				>
					<ChevronLeft aria-hidden className="size-7" />
				</button>
				<h1 className="text-center text-base font-semibold">Nowa rolka</h1>
			</div>
			<div className="pt-28">
				<NoList failed={failed} onRetry={onRetry} />
			</div>
		</div>
	);
}

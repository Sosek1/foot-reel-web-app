// The buttons under the finished reel: saving it to the phone, or passing it on.
import { Button } from "@/components/ui/button";
import type { Device, ReelSave, Way } from "@/lib/reel-save";
import { useReelSave } from "@/lib/use-reel-save";

const STARTED: Record<Device, string> = {
	phone: "Pobieranie rozpoczęte. Film znajdziesz w galerii, w albumie „Pobrane” lub „Download”.",
	apple: "Pobieranie rozpoczęte. Film znajdziesz w aplikacji Pliki.",
	computer: "Pobieranie rozpoczęte. Film znajdziesz w pobranych plikach.",
};

const TOO_BIG = "Ta rolka jest za duża, żeby ją stąd udostępnić. Pobierz ją i wyślij ";

function said(current: ReelSave, way: Way, device: Device) {
	switch (current.state) {
		case "fetching":
			// Read out once, and not shown: the percentage on the button would be read at each step.
			return "Pobieranie rolki. Możesz je przerwać.";
		case "ready":
			return "Rolka jest gotowa. Stuknij jeszcze raz.";
		case "too_big":
			return TOO_BIG + (device === "computer" ? "z pobranych plików." : "z galerii.");
		case "started":
			// Inside another app's browser a download may go nowhere, and the page cannot know.
			return way === "download" && device !== "computer"
				? `${STARTED[device]} Nie widzisz filmu? Otwórz tę stronę w przeglądarce telefonu.`
				: STARTED[device];
		default:
			return "";
	}
}

function failure(current: ReelSave, way: Way) {
	if (current.state !== "failed") return null;
	if (current.action === "download") return "Nie udało się pobrać rolki. Spróbuj ponownie.";
	return way === "apple"
		? "Nie udało się przygotować rolki. Spróbuj ponownie."
		: "Nie udało się udostępnić rolki. Spróbuj ponownie albo ją pobierz.";
}

export function ReelSaving(props: {
	orderId: string;
	reelId: string;
	covered: boolean;
	onGone: () => void;
	onRefused: (status: 401 | 403) => void;
}) {
	const { way, device, current, share, download, cancel } = useReelSave(props);
	const fetching = current.state === "fetching";
	const busy = fetching || current.state === "asking";
	const shareLabel = fetching
		? `Pobieranie… ${current.percent}%`
		: way === "apple"
			? "Zapisz lub udostępnij"
			: "Udostępnij";
	const failed = failure(current, way);

	return (
		<div className="flex flex-col gap-2 text-center text-sm text-pretty">
			<div className="flex gap-2">
				{way !== "download" && (
					<Button
						variant={way === "both" ? "secondary" : "default"}
						className="h-12 flex-1 tabular-nums"
						disabled={busy}
						onClick={share}
					>
						{shareLabel}
					</Button>
				)}
				{way !== "apple" && (
					<Button className="h-12 flex-1" disabled={busy} onClick={download}>
						Pobierz rolkę
					</Button>
				)}
			</div>
			{fetching && (
				<Button variant="ghost" className="h-11" onClick={cancel}>
					Przerwij
				</Button>
			)}
			{way === "apple" && (
				<p className="text-muted-foreground">
					Aby film trafił do Zdjęć, wybierz w oknie zapisanie wideo.
				</p>
			)}
			<p role="status" className={fetching ? "sr-only" : "text-muted-foreground empty:-mt-2"}>
				{said(current, way, device)}
			</p>
			{failed && (
				<p role="alert" className="text-destructive">
					{failed}
				</p>
			)}
			{/* Here only this button asks for a download's link, so it stays while the link is on its way. */}
			{way === "apple" && (current.state === "failed" || current.state === "asking") && (
				<Button variant="secondary" className="h-12 w-full" disabled={busy} onClick={download}>
					Pobierz do Plików
				</Button>
			)}
		</div>
	);
}

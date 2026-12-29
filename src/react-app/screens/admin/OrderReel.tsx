// The finished reel on an order's screen. One part with a narrow interface: the order, the upload and
// callbacks. Never log a name or a link.
import { useRef, useState } from "react";
import { Play, Upload as UploadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AdminOrder, ApiResult } from "@/lib/api";
import { problemOf, REASONS } from "@/lib/sending";
import type { ReelSending } from "@/lib/use-reel-upload";
import { ClipPicture } from "../footballer/ClipTile";
import { DeleteReelDialog } from "./DeleteReelDialog";

export function OrderReel({
	order,
	stale,
	upload,
	onCheck,
	onPreview,
	onChanged,
	onRemovalAnswered,
	onRefused,
}: {
	order: AdminOrder;
	/** The order could not be fetched again, so it may not show what arrived. */
	stale: boolean;
	upload: ReelSending;
	/** A file was chosen and fits: it is watched before it goes. */
	onCheck: (file: File) => void;
	onPreview: (reelId: string, name: string) => void;
	/** The reel may be gone, so the order has to be fetched again. */
	onChanged: () => void;
	onRemovalAnswered: () => void;
	onRefused: (result: ApiResult<unknown>) => boolean;
}) {
	const input = useRef<HTMLInputElement>(null);
	const [wrong, setWrong] = useState<string | null>(null);
	const [removing, setRemoving] = useState(false);

	const { current } = upload;
	const mine = current?.orderId === order.id ? current : null;
	const onTheWay = mine && mine.state !== "sent" ? mine : null;
	/** The reel has arrived and the order does not show it yet. */
	const arriving = mine?.state === "sent";
	const elsewhere = !mine && upload.unfinished;
	/** An account that is no longer a footballer's takes no new reel. */
	const takes = order.footballer.name !== null;
	const { reel } = order;
	const choose = () => input.current?.click();

	function chosen(file: File) {
		const problem = problemOf(file);
		setWrong(problem ? REASONS[problem] : null);
		if (!problem) onCheck(file);
	}

	return (
		<section aria-label="Gotowa rolka" className="flex flex-col gap-2">
			<input
				ref={input}
				type="file"
				accept=".mp4,video/mp4"
				className="hidden"
				aria-label="Plik rolki"
				onChange={(event) => {
					const file = event.target.files?.[0];
					// The same file can be chosen again.
					event.target.value = "";
					if (file) chosen(file);
				}}
			/>

			{(onTheWay?.state === "sending" || onTheWay?.state === "publishing" || arriving) && (
				<div className="flex flex-col gap-2 rounded-xl bg-muted p-3">
					{onTheWay?.state === "sending" ? (
						<>
							<div className="flex items-center justify-between gap-3">
								<p className="text-sm font-medium">Wgrywanie rolki</p>
								<p className="text-sm text-muted-foreground tabular-nums">{onTheWay.percent}%</p>
							</div>
							<div
								role="progressbar"
								aria-label="Wgrywanie rolki"
								aria-valuenow={onTheWay.percent}
								className="h-[3px] overflow-hidden rounded-full bg-border"
							>
								<div className="h-full bg-primary" style={{ width: `${onTheWay.percent}%` }} />
							</div>
							<Button variant="ghost" className="h-11 self-end" onClick={() => void upload.cancel()}>
								Przerwij
							</Button>
						</>
					) : (
						<p role="status" className="py-2 text-sm font-medium">
							{arriving && stale ? "Rolka dotarła do piłkarza." : "Wysyłanie do piłkarza…"}
						</p>
					)}
				</div>
			)}

			{(onTheWay?.state === "failed" || onTheWay?.state === "unclear") && (
				<div className="flex flex-col gap-2 rounded-xl bg-muted p-3">
					<p role="alert" className="text-sm font-medium">
						{onTheWay.state === "failed"
							? "Nie udało się wgrać rolki."
							: "Nie wiemy, czy rolka dotarła do piłkarza."}
					</p>
					<Button className="h-11" onClick={upload.retry}>
						Spróbuj ponownie
					</Button>
					{onTheWay.state === "failed" && (
						<Button variant="ghost" className="h-11" onClick={() => void upload.cancel()}>
							Porzuć
						</Button>
					)}
				</div>
			)}

			{!onTheWay && !arriving && reel && (
				<div className="flex gap-3 rounded-xl bg-muted p-3">
					<button
						type="button"
						aria-label="Podgląd rolki"
						onClick={() => onPreview(reel.id, reel.name)}
						className="relative h-28 w-[63px] shrink-0 overflow-hidden rounded-md bg-background"
					>
						<ClipPicture
							src={reel.picture}
							fallback={order.clips[0]?.picture ?? undefined}
							label=""
						/>
						<Play
							aria-hidden
							className="absolute inset-0 m-auto size-6 fill-current text-white drop-shadow-md"
						/>
					</button>
					<div className="flex min-w-0 flex-1 flex-col gap-1">
						<h2 className="text-sm font-medium">Gotowa rolka</h2>
						<p className="text-sm text-muted-foreground">Widać ją u piłkarza</p>
						<div className="mt-auto flex gap-2">
							{takes && (
								<Button variant="outline" className="h-11" disabled={elsewhere} onClick={choose}>
									Podmień
								</Button>
							)}
							<Button variant="destructive" className="h-11" onClick={() => setRemoving(true)}>
								Usuń
							</Button>
						</div>
					</div>
				</div>
			)}

			{!onTheWay && !arriving && !reel && takes && (
				<Button className="h-12" disabled={elsewhere} onClick={choose}>
					<UploadIcon aria-hidden />
					Dodaj gotową rolkę
				</Button>
			)}

			{elsewhere && (takes || reel) && (
				<p className="text-sm text-muted-foreground">
					Najpierw dokończ wysyłanie rolki w innym zamówieniu.
				</p>
			)}
			{wrong && !onTheWay && (
				<p role="alert" className="text-sm text-destructive">
					{wrong}
				</p>
			)}

			{removing && reel && (
				<DeleteReelDialog
					orderId={order.id}
					reelId={reel.id}
					footballerName={order.footballer.name ?? "Piłkarz"}
					onRefused={onRefused}
					onAnswered={onRemovalAnswered}
					// Also after a failed attempt: the order shows what is really left.
					onClose={() => {
						setRemoving(false);
						onChanged();
					}}
				/>
			)}
		</section>
	);
}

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

/**
 * The reel's 9:16 frame: as high as the screen allows in one column, as wide as its column beside
 * the notes and clips. The `@min` classes read the width of the order's content.
 */
const FRAME =
	"relative mx-auto aspect-[9/16] h-[min(54dvh,480px)] max-w-full overflow-hidden rounded-xl @min-[560px]:h-auto @min-[560px]:w-full";
/** The same, from `md` up only. */
const WIDE_FRAME =
	"md:relative md:mx-auto md:aspect-[9/16] md:h-[min(54dvh,480px)] md:max-w-full md:justify-center @min-[560px]:md:h-auto @min-[560px]:md:w-full";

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
		<section aria-label="Gotowa rolka" className="flex flex-col gap-2 empty:hidden">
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
				<div className={`flex flex-col gap-2 rounded-xl bg-muted p-3 ${WIDE_FRAME}`}>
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
					{onTheWay.state === "failed" && reel && (
						<p className="text-sm text-muted-foreground">Piłkarz dalej widzi poprzednią rolkę.</p>
					)}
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
				<>
					<button
						type="button"
						aria-label="Podgląd rolki"
						onClick={() => onPreview(reel.id, reel.name)}
						className={`${FRAME} bg-card`}
					>
						<ClipPicture
							src={reel.picture}
							fallback={order.clips[0]?.picture ?? undefined}
							label=""
						/>
						<Play
							aria-hidden
							className="absolute inset-0 m-auto size-10 fill-current text-white drop-shadow-md"
						/>
					</button>
					<div className="flex flex-wrap justify-center gap-2">
						{takes && (
							<Button variant="secondary" className="h-11" disabled={elsewhere} onClick={choose}>
								Podmień rolkę
							</Button>
						)}
						<Button
							variant="ghost"
							className="h-11 text-muted-foreground"
							onClick={() => setRemoving(true)}
						>
							Usuń
						</Button>
					</div>
				</>
			)}

			{!onTheWay && !arriving && !reel && takes && (
				<>
					<Button className="h-12 md:hidden" disabled={elsewhere} onClick={choose}>
						<UploadIcon aria-hidden />
						Dodaj gotową rolkę
					</Button>
					<button
						type="button"
						disabled={elsewhere}
						onClick={choose}
						className={`${FRAME} hidden w-auto flex-col items-center justify-center gap-2 border border-dashed p-3 text-center text-sm font-medium hover:bg-card disabled:opacity-50 md:flex`}
					>
						<UploadIcon aria-hidden className="size-6" />
						Dodaj gotową rolkę
					</button>
				</>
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

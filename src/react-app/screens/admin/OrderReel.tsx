// The finished reel on an order's screen. One part with a narrow interface: the order, the upload and
// callbacks. Never log a name or a link.
import { useEffect, useRef, useState, type DragEvent, type RefObject } from "react";
import { Upload as UploadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AdminOrder, ApiResult } from "@/lib/api";
import { problemOf, REASONS, takeDrop } from "@/lib/sending";
import type { ReelSending } from "@/lib/use-reel-upload";
import { ReelPlayer } from "../footballer/ReelPlayer";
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
	input,
	covered,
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
	/** The file input, which the bar over a wide screen opens too. */
	input: RefObject<HTMLInputElement | null>;
	/** A preview or the check lies over the order. */
	covered: boolean;
	/** A file was chosen and fits: it is watched before it goes. */
	onCheck: (file: File) => void;
	/** The reel on the full screen, with the link it is playing from. */
	onPreview: (reelId: string, name: string, url: string) => void;
	/** The reel may be gone, so the order has to be fetched again. */
	onChanged: () => void;
	onRemovalAnswered: () => void;
	onRefused: (result: ApiResult<unknown>) => boolean;
}) {
	/** Why the last file was not taken. A new object each time, so that the same reason counts again. */
	const [wrong, setWrong] = useState<{ reason: string } | null>(null);
	const wrongText = useRef<HTMLParagraphElement>(null);
	// The bar's button works from far down the clips, where the reason would be out of sight.
	useEffect(() => {
		wrongText.current?.scrollIntoView({ block: "nearest" });
	}, [wrong]);
	const [removing, setRemoving] = useState(false);
	/** Every order starts muted. */
	const [sound, setSound] = useState(false);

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
	/** Whether a dropped file would be taken now. */
	const open = takes && !onTheWay && !arriving && !elsewhere;
	/** Files are being dragged over the reel's place. */
	const [over, setOver] = useState(false);
	const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");

	function dragOver(event: DragEvent) {
		if (!open || !hasFiles(event)) return;
		event.preventDefault();
		event.dataTransfer.dropEffect = "copy";
		setOver(true);
	}

	/** Also fired between the parts of the place, which does not end the drag over it. */
	function dragLeave(event: DragEvent) {
		if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
	}

	/** A dropped file goes the way of a chosen one: nothing is sent before the check. */
	function drop(event: DragEvent) {
		setOver(false);
		if (!hasFiles(event)) return;
		event.preventDefault();
		const taken = open ? takeDrop([...event.dataTransfer.files]) : null;
		if (!taken) return;
		if ("refusal" in taken) return setWrong({ reason: taken.refusal });
		setWrong(null);
		onCheck(taken.file);
	}

	function chosen(file: File) {
		const problem = problemOf(file);
		setWrong(problem ? { reason: REASONS[problem] } : null);
		if (!problem) onCheck(file);
	}

	return (
		<section aria-label="Gotowa rolka">
			{/* The dialog stays outside: React hands its events, drops too, to what renders it. */}
			<div
				data-testid="reel-drop"
				onDragOver={dragOver}
				onDragLeave={dragLeave}
				onDrop={drop}
				className={`flex flex-col gap-2 rounded-xl ${over && open ? "outline-2 outline-offset-4 outline-foreground outline-dashed" : ""}`}
			>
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
						<ReelPlayer
							key={reel.id}
							linkPath={`/api/admin/orders/${order.id}/reel/${reel.id}/link`}
							frame={`${FRAME} shrink-0 bg-card`}
							picture={reel.picture}
							sound={sound}
							onSound={setSound}
							covered={covered || removing}
							onOpen={(url) => onPreview(reel.id, reel.name, url)}
							onGone={onChanged}
							// A request nobody made must not take away files that are not sent yet.
							onRefused={(status, asked) => asked && onRefused({ ok: false, status, error: "refused" })}
						/>
						<div className="flex flex-wrap justify-center gap-2">
							{takes && (
								<Button
									variant="secondary"
									className="h-11 md:hidden"
									disabled={elsewhere}
									onClick={choose}
								>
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
							<span className="font-normal text-muted-foreground">albo upuść plik tutaj</span>
						</button>
					</>
				)}

				{elsewhere && (takes || reel) && (
					<p className="text-sm text-muted-foreground">
						Najpierw dokończ wysyłanie rolki w innym zamówieniu.
					</p>
				)}
				{wrong && !onTheWay && (
					<p ref={wrongText} role="alert" className="scroll-my-20 text-sm text-destructive">
						{wrong.reason}
					</p>
				)}
			</div>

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

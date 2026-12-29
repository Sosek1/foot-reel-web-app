// The chosen file, watched beside the footballer's name before anything leaves the computer.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sentAt } from "@/lib/notes";

const size = (bytes: number) =>
	`${(bytes / 1024 / 1024).toLocaleString("pl-PL", { maximumFractionDigits: 1 })} MB`;

export function ReelReview({
	file,
	footballerName,
	orderedAt,
	replaces,
	busy,
	onSend,
	onClose,
}: {
	file: File;
	footballerName: string;
	/** One footballer can send two orders on one day. */
	orderedAt: string;
	/** The order has a reel already. */
	replaces: boolean;
	/** Another reel is on its way. */
	busy: boolean;
	onSend: () => void;
	onClose: () => void;
}) {
	const video = useRef<HTMLVideoElement>(null);
	const close = useRef<HTMLButtonElement>(null);
	/** "bad": this browser cannot show its picture. */
	const [playable, setPlayable] = useState<"unknown" | "good" | "bad">("unknown");

	// The file's local address lives as long as this screen does.
	useLayoutEffect(() => {
		const element = video.current;
		if (!element) return;
		const address = URL.createObjectURL(file);
		element.src = address;
		return () => {
			element.removeAttribute("src");
			element.load();
			URL.revokeObjectURL(address);
		};
	}, [file]);

	useEffect(() => close.current?.focus(), []);
	useEffect(() => {
		const escape = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		window.addEventListener("keydown", escape);
		return () => window.removeEventListener("keydown", escape);
	}, [onClose]);

	return (
		<div
			role="dialog"
			aria-modal="true"
			aria-label="Sprawdź rolkę"
			className="absolute inset-0 z-20 bg-background/80"
		>
			<div className="mx-auto flex h-full w-full max-w-[430px] flex-col bg-black text-white">
				<div className="flex items-center gap-1 px-2 pt-[max(8px,env(safe-area-inset-top))] pb-2">
					<button
						ref={close}
						type="button"
						aria-label="Zamknij"
						onClick={onClose}
						className="flex size-12 shrink-0 items-center justify-center"
					>
						<X aria-hidden className="size-7" />
					</button>
					<div className="min-w-0 flex-1">
						<p className="text-base font-semibold wrap-anywhere">Dla: {footballerName}</p>
						<p className="text-sm text-white/75 tabular-nums">Zamówienie z {sentAt(orderedAt)}</p>
					</div>
				</div>

				<div className="min-h-0 flex-1">
					<video
						ref={video}
						controls
						autoPlay
						muted
						playsInline
						preload="auto"
						onLoadedData={(event) =>
							setPlayable(event.currentTarget.videoWidth > 0 ? "good" : "bad")
						}
						onError={(event) => {
							// Not the address being taken away on closing.
							if (event.currentTarget.hasAttribute("src")) setPlayable("bad");
						}}
						className="size-full object-contain"
					/>
				</div>

				<div className="flex flex-col gap-2 px-4 pt-2 pb-[max(12px,env(safe-area-inset-bottom))]">
					<p className="text-sm break-all text-white/75 tabular-nums">
						{file.name}, {size(file.size)}
					</p>
					{replaces && <p className="text-sm font-medium">Zastąpi obecną rolkę.</p>}
					{playable === "bad" && (
						<p role="alert" className="text-sm text-pretty text-destructive">
							Tego pliku nie da się tu odtworzyć, więc piłkarz też może go nie zobaczyć. Zapisz
							rolkę jako MP4 z kodekiem H.264.
						</p>
					)}
					<Button
						className="h-12 bg-white text-black hover:bg-white/90"
						disabled={playable !== "good" || busy}
						onClick={onSend}
					>
						Wyślij
					</Button>
				</div>
			</div>
		</div>
	);
}

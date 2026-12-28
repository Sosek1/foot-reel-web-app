import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { ApiResult } from "@/lib/api";
import {
	createUpload,
	MAX_FILES,
	type RejectReason,
	type UploadItem,
} from "@/lib/upload";
import { uploadSteps } from "@/lib/upload-steps";

const REASONS: Record<RejectReason, string> = {
	type: "to nie jest plik .mp4",
	size: "większy niż 100 MB",
	empty: "pusty plik",
	name: "za długa nazwa",
};

function stateText({ state, percent, reason }: UploadItem) {
	switch (state) {
		case "waiting":
			return "czeka";
		case "sending":
			return `wysyłanie ${percent}%`;
		case "added":
			return "dodany";
		case "skipped":
			return "pominięty, już jest w puli";
		case "failed":
			return "nieudany";
		case "rejected":
			return `odrzucony: ${REASONS[reason!]}`;
	}
}

/** Picks files and sends them. Leaving the view stops whatever has not arrived yet. */
export function ClipUpload({
	clipsPath,
	onRefused,
	onBusy,
	onDone,
}: {
	clipsPath: string;
	onRefused: (result: ApiResult<unknown>) => void;
	onBusy: (busy: boolean) => void;
	onDone: () => void;
}) {
	const [items, setItems] = useState<UploadItem[]>([]);
	const [tooMany, setTooMany] = useState<number | null>(null);
	const [running, setRunning] = useState(false);
	const upload = useRef<ReturnType<typeof createUpload<File>> | null>(null);
	const left = useRef(false);
	const inputId = useId();

	useEffect(() => {
		left.current = false;
		return () => {
			left.current = true;
			upload.current?.stop();
		};
	}, []);

	useEffect(() => {
		if (!running) return;
		const warn = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, [running]);

	async function follow(work: Promise<void>) {
		setRunning(true);
		onBusy(true);
		await work;
		if (left.current) return;
		setRunning(false);
		onBusy(false);
		onDone();
	}

	function choose(files: File[]) {
		if (files.length === 0) return;
		if (files.length > MAX_FILES) {
			setTooMany(files.length);
			setItems([]);
			upload.current = null;
			return;
		}
		setTooMany(null);
		upload.current = createUpload(
			files,
			crypto.randomUUID(),
			uploadSteps(clipsPath, onRefused),
			setItems,
		);
		void follow(upload.current.run());
	}

	const count = (state: UploadItem["state"]) => items.filter((item) => item.state === state).length;
	const failed = count("failed");
	const withoutPicture = items.filter((item) => item.noPicture).length;

	return (
		<section className="flex flex-col gap-3 rounded-xl border p-3">
			<label htmlFor={inputId} className="font-medium">
				Wgraj klipy (pliki .mp4, do {MAX_FILES} naraz)
			</label>
			<input
				id={inputId}
				type="file"
				accept=".mp4,video/mp4"
				multiple
				disabled={running}
				className="w-full min-w-0 text-sm file:mr-3 file:h-11 file:rounded-lg file:border file:bg-background file:px-3 file:font-medium disabled:opacity-50"
				onChange={(event) => {
					choose([...(event.target.files ?? [])]);
					// So that the same files can be picked again.
					event.target.value = "";
				}}
			/>
			{tooMany !== null && (
				<p role="alert" className="text-destructive">
					Wybrano {tooMany} plików. Naraz można wgrać najwyżej {MAX_FILES}. Nic nie wysłano.
				</p>
			)}
			{items.length > 0 && (
				<>
					<p role="status" className="text-sm font-medium">
						{running ? "Wgrywanie… " : "Gotowe. "}
						Dodane: {count("added")}, pominięte: {count("skipped")}, nieudane: {failed}
						{count("rejected") > 0 && `, odrzucone: ${count("rejected")}`}
						{withoutPicture > 0 && `, bez miniatury: ${withoutPicture}`}.
					</p>
					{running && <p className="text-sm text-muted-foreground">Nie zamykaj tej karty.</p>}
					{!running && failed > 0 && (
						<Button
							className="h-11 self-start text-base"
							onClick={() => upload.current && void follow(upload.current.retry())}
						>
							Ponów nieudane
						</Button>
					)}
					<ul className="max-h-64 divide-y overflow-y-auto rounded-lg border text-sm">
						{items.map((item, index) => (
							<li key={index} className="flex flex-wrap justify-between gap-x-3 px-2 py-1">
								<span className="min-w-0 break-all">{item.name}</span>
								<span
									className={
										item.state === "failed" || item.state === "rejected"
											? "text-destructive"
											: "text-muted-foreground"
									}
								>
									{stateText(item)}
								</span>
							</li>
						))}
					</ul>
				</>
			)}
		</section>
	);
}

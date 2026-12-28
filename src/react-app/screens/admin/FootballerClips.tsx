import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { api, type ApiResult, type Clip, type Footballer } from "@/lib/api";
import { ClipUpload } from "./ClipUpload";
import { DeleteClipDialog } from "./DeleteClipDialog";
import { WatchClipDialog } from "./WatchClipDialog";

type List = { kind: "loading" } | { kind: "failed" } | { kind: "loaded"; clips: Clip[] };

type Open = { kind: "watch" | "delete"; clip: Clip } | { kind: "leave" } | null;

const size = (bytes: number) =>
	`${(bytes / 1024 / 1024).toLocaleString("pl-PL", { maximumFractionDigits: 1 })} MB`;

/** One footballer's pool. */
export function FootballerClips({
	footballer,
	onRefused,
	onBack,
}: {
	footballer: Footballer;
	/** Leaves the screen on 401 or 403, and then answers true. */
	onRefused: (result: ApiResult<unknown>) => boolean;
	onBack: () => void;
}) {
	const [list, setList] = useState<List>({ kind: "loading" });
	const [open, setOpen] = useState<Open>(null);
	const [uploading, setUploading] = useState(false);
	const clipsPath = `/api/admin/footballers/${footballer.id}/clips`;

	/** Answers can come out of order, and an older one must not replace a newer list. */
	const lastLoad = useRef(0);

	const load = useCallback(() => {
		const thisLoad = ++lastLoad.current;
		void api<{ clips: Clip[] }>(clipsPath).then((result) => {
			if (thisLoad !== lastLoad.current) return;
			if (result.ok) setList({ kind: "loaded", clips: result.data.clips });
			else if (!onRefused(result)) setList({ kind: "failed" });
		});
	}, [clipsPath, onRefused]);

	useEffect(load, [load]);

	const reload = () => {
		setList({ kind: "loading" });
		load();
	};

	return (
		<>
			<Button
				variant="outline"
				className="h-11 self-start"
				onClick={() => (uploading ? setOpen({ kind: "leave" }) : onBack())}
			>
				Wróć do listy
			</Button>
			<h1 className="text-2xl font-semibold break-words">{footballer.name}</h1>

			<ClipUpload clipsPath={clipsPath} onRefused={onRefused} onBusy={setUploading} onDone={load} />

			{list.kind === "loading" && <p className="text-muted-foreground">Ładowanie…</p>}
			{list.kind === "failed" && (
				<div className="flex flex-col items-start gap-3">
					<p role="alert">Nie udało się pobrać klipów.</p>
					<Button variant="outline" className="h-11" onClick={reload}>
						Spróbuj ponownie
					</Button>
				</div>
			)}
			{list.kind === "loaded" && list.clips.length === 0 && (
				<p className="text-muted-foreground">W puli nie ma jeszcze klipów.</p>
			)}
			{list.kind === "loaded" && list.clips.length > 0 && (
				<>
					<p className="text-sm text-muted-foreground">Klipów w puli: {list.clips.length}</p>
					<ul className="divide-y rounded-xl border">
						{list.clips.map((clip) => (
							<li
								key={clip.id}
								className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
							>
								<div className="min-w-0">
									<p className="font-medium break-all">{clip.name}</p>
									<p className="text-sm text-muted-foreground">
										{size(clip.size)}, {new Date(clip.createdAt).toLocaleDateString("pl-PL")}
									</p>
								</div>
								<div className="flex shrink-0 gap-2">
									<Button
										variant="outline"
										className="h-11"
										onClick={() => setOpen({ kind: "watch", clip })}
									>
										Obejrzyj
									</Button>
									<Button
										variant="destructive"
										className="h-11"
										onClick={() => setOpen({ kind: "delete", clip })}
									>
										Usuń
									</Button>
								</div>
							</li>
						))}
					</ul>
				</>
			)}

			{open?.kind === "watch" && (
				<WatchClipDialog
					clip={open.clip}
					clipsPath={clipsPath}
					onRefused={onRefused}
					onClose={() => setOpen(null)}
				/>
			)}
			{open?.kind === "delete" && (
				<DeleteClipDialog
					clip={open.clip}
					footballerName={footballer.name}
					clipsPath={clipsPath}
					onRefused={onRefused}
					// Also after a failed attempt: the list shows what is really left.
					onClose={() => {
						setOpen(null);
						load();
					}}
					onDeleted={() => {
						setOpen(null);
						load();
					}}
				/>
			)}
			{open?.kind === "leave" && (
				<Dialog open onOpenChange={(isOpen) => !isOpen && setOpen(null)}>
					<DialogContent showCloseButton={false}>
						<DialogHeader>
							<DialogTitle>Przerwać wgrywanie?</DialogTitle>
							<DialogDescription>
								Pliki, które jeszcze się nie wgrały, nie trafią do puli.
							</DialogDescription>
						</DialogHeader>
						<Button variant="destructive" className="h-11 text-base" onClick={onBack}>
							Przerwij i wróć
						</Button>
						<Button className="h-11 text-base" onClick={() => setOpen(null)}>
							Wgrywaj dalej
						</Button>
					</DialogContent>
				</Dialog>
			)}
		</>
	);
}

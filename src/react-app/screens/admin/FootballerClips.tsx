import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { api, type ApiResult, type Footballer, type PoolClip } from "@/lib/api";
import { initials } from "@/lib/initials";
import { ClipPicture } from "../footballer/ClipTile";
import { ClipUpload } from "./ClipUpload";
import { NewPasswordDialog } from "./NewPasswordDialog";
import { PasswordDialog, type Credentials } from "./PasswordDialog";

type List = { kind: "loading" } | { kind: "failed" } | { kind: "loaded"; clips: PoolClip[] };

type Open =
	| { kind: "leave" }
	| { kind: "confirm" }
	| { kind: "password"; credentials: Credentials }
	| null;

/** One footballer's page: who they are and all their clips at a glance. */
export function FootballerClips({
	footballer,
	version,
	covered,
	onRefused,
	onHold,
	onPreview,
	onBack,
}: {
	footballer: Footballer;
	/** Grows when a clip may have gone, so that the list is fetched again. */
	version: number;
	/** A preview is over this page. */
	covered: boolean;
	/** Leaves the screen on 401 or 403, and then answers true. */
	onRefused: (result: ApiResult<unknown>) => boolean;
	/** Stops the phone's Back from closing this page, and lets it again. */
	onHold: (held: boolean) => void;
	onPreview: (clip: PoolClip) => void;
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
		void api<{ clips: PoolClip[] }>(clipsPath).then((result) => {
			if (thisLoad !== lastLoad.current) return;
			if (result.ok) setList({ kind: "loaded", clips: result.data.clips });
			else if (!onRefused(result)) setList({ kind: "failed" });
		});
	}, [clipsPath, onRefused]);

	useEffect(load, [load, version]);

	// Leaving would stop an upload, or lose a password that is shown once. Not while a preview is
	// over the page, which Back must still close.
	const held = !covered && (uploading || open?.kind === "password");
	useEffect(() => {
		onHold(held);
		return () => onHold(false);
	}, [held, onHold]);

	function leave() {
		onHold(false);
		onBack();
	}

	const reload = () => {
		setList({ kind: "loading" });
		load();
	};

	return (
		<>
			<div className="-mx-3 flex items-center">
				<button
					type="button"
					aria-label="Wróć do piłkarzy"
					onClick={() => (uploading ? setOpen({ kind: "leave" }) : leave())}
					className="flex size-12 items-center justify-center"
				>
					<ChevronLeft aria-hidden className="size-7" />
				</button>
			</div>

			<div className="flex items-center gap-4">
				<span
					aria-hidden
					className="flex size-[72px] shrink-0 items-center justify-center rounded-full bg-secondary text-2xl font-medium"
				>
					{initials(footballer.name)}
				</span>
				<div className="min-w-0">
					<h1 className="text-lg font-semibold tracking-tight break-words">{footballer.name}</h1>
					<p className="text-sm break-all text-muted-foreground">{footballer.email}</p>
				</div>
			</div>

			<Button variant="secondary" className="h-12" onClick={() => setOpen({ kind: "confirm" })}>
				Ustaw nowe hasło
			</Button>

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
				<p className="px-4 py-6 text-center text-sm text-muted-foreground">
					Ten piłkarz nie ma jeszcze klipów.
				</p>
			)}
			{list.kind === "loaded" && list.clips.length > 0 && (
				<ul aria-label="Klipy w puli" className="-mx-4 grid grid-cols-3 gap-0.5 md:grid-cols-6">
					{list.clips.map((clip) => (
						<li key={clip.id} className="relative aspect-9/16 overflow-hidden bg-muted">
							<button
								type="button"
								aria-label={`Podgląd: ${clip.name}`}
								onClick={() => onPreview(clip)}
								className="absolute inset-0"
							>
								<ClipPicture src={clip.picture} label={clip.name} />
							</button>
						</li>
					))}
				</ul>
			)}

			{open?.kind === "confirm" && (
				<NewPasswordDialog
					footballer={footballer}
					onRefused={onRefused}
					onClose={() => setOpen(null)}
					onReplaced={(password) =>
						setOpen({ kind: "password", credentials: { email: footballer.email, password } })
					}
				/>
			)}
			{open?.kind === "password" && (
				<PasswordDialog credentials={open.credentials} onClose={() => setOpen(null)} />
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
						<Button variant="destructive" className="h-11 text-base" onClick={leave}>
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

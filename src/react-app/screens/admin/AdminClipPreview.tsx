// One clip or reel on the full screen, for an administrator. Never log its link.
import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, type ApiResult, type PoolClip } from "@/lib/api";
import { sentAt } from "@/lib/notes";
import { DeleteClipDialog } from "./DeleteClipDialog";
import type { PreviewWords } from "./preview-words";

type State = { kind: "loading" } | { kind: "gone" } | { kind: "failed" } | { kind: "playing"; url: string };

const size = (bytes: number) =>
	`${(bytes / 1024 / 1024).toLocaleString("pl-PL", { maximumFractionDigits: 1 })} MB`;

/** What a preview opened from a pool adds. */
export type FromPool = {
	clip: PoolClip;
	footballerName: string;
	/** The clip may be gone, so the list has to be fetched again. */
	onChanged: () => void;
};

export function AdminClipPreview({
	linkPath,
	initialUrl,
	words,
	name,
	pool,
	onRefused,
	onClose,
}: {
	/** Where the link is asked for. */
	linkPath: string;
	/** A link already playing, so that the file is not downloaded again. */
	initialUrl?: string;
	words: PreviewWords;
	name: string;
	/** Only from a pool, where the clip can be deleted. */
	pool?: FromPool & { footballerId: string };
	/** Leaves the screen on 401 or 403, and then answers true. */
	onRefused: (result: ApiResult<unknown>) => boolean;
	onClose: () => void;
}) {
	const [state, setState] = useState<State>(
		initialUrl ? { kind: "playing", url: initialUrl } : { kind: "loading" },
	);
	/** The link handed over may have run out: one new one is asked for by itself. */
	const renewable = useRef(Boolean(initialUrl));
	const close = useRef<HTMLButtonElement>(null);
	const [deleting, setDeleting] = useState(false);
	/** What opened the preview, read before the screen beneath stops taking focus. */
	const [opener] = useState(() => document.activeElement);

	// A link lasts an hour, so it is asked for at the moment of watching.
	/** Only a load that was asked for leaves the screen on a refusal: files may not be sent yet. */
	const load = useCallback((asked: boolean) => {
		void api<{ url: string }>(linkPath).then(
			(result) => {
				if (result.ok) setState({ kind: "playing", url: result.data.url });
				else if (result.status === 404) setState({ kind: "gone" });
				else if (!(asked && onRefused(result))) setState({ kind: "failed" });
			},
		);
	}, [linkPath, onRefused]);

	useEffect(() => {
		if (!initialUrl) load(true);
	}, [initialUrl, load]);

	useEffect(() => {
		close.current?.focus();
		return () => {
			if (opener instanceof HTMLElement) opener.focus();
		};
	}, [opener]);

	useEffect(() => {
		const escape = (event: KeyboardEvent) => {
			// A dialog over the preview takes its own Escape, and marks it as used.
			if (event.key === "Escape" && !event.defaultPrevented) onClose();
		};
		window.addEventListener("keydown", escape);
		return () => window.removeEventListener("keydown", escape);
	}, [onClose]);

	return (
		<div
			role="dialog"
			aria-modal="true"
			aria-label={words.label}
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
					<p className="min-w-0 flex-1 text-sm font-medium break-all">{name}</p>
				</div>

				<div className="relative min-h-0 flex-1">
					{state.kind === "playing" && (
						<video
							src={state.url}
							controls
							autoPlay
							playsInline
							preload="auto"
							onError={() => {
								if (!renewable.current) return setState({ kind: "failed" });
								renewable.current = false;
								setState({ kind: "loading" });
								load(false);
							}}
							className="size-full object-contain"
						/>
					)}
					{state.kind !== "playing" && (
						<div className="flex size-full flex-col items-center justify-center gap-1 p-6 text-center">
							{state.kind === "loading" && <p>Ładowanie…</p>}
							{state.kind === "gone" && <p role="alert">{words.gone}</p>}
							{state.kind === "failed" && (
								<>
									<p role="alert">{words.failed}</p>
									<Button
										variant="ghost"
										className="h-11 text-white/75"
										onClick={() => {
											setState({ kind: "loading" });
											load(true);
										}}
									>
										Spróbuj ponownie
									</Button>
								</>
							)}
						</div>
					)}
				</div>

				{pool && (
					<div className="flex flex-col gap-2 px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]">
						{pool.clip.note && (
							// Focusable, so that a long note can be scrolled from the keyboard.
							<div
								role="region"
								aria-label="Notatka"
								tabIndex={0}
								className="max-h-[30dvh] overflow-y-auto overscroll-contain text-sm wrap-anywhere whitespace-pre-line"
							>
								{pool.clip.note}
							</div>
						)}
						<div className="flex items-center justify-between gap-3">
							<div className="text-sm text-white/75 tabular-nums">
								<p>
									{size(pool.clip.size)}, {new Date(pool.clip.createdAt).toLocaleDateString("pl-PL")}
								</p>
								{pool.clip.removedAt && <p>Usunięty przez piłkarza, {sentAt(pool.clip.removedAt)}</p>}
							</div>
							<Button variant="destructive" className="h-11" onClick={() => setDeleting(true)}>
								Usuń
							</Button>
						</div>
					</div>
				)}
			</div>

			{pool && deleting && (
				<DeleteClipDialog
					clip={pool.clip}
					footballerName={pool.footballerName}
					clipsPath={`/api/admin/footballers/${pool.footballerId}/clips`}
					onRefused={onRefused}
					// Also after a failed attempt: the list shows what is really left.
					onClose={() => {
						setDeleting(false);
						pool.onChanged();
					}}
					onDeleted={() => {
						pool.onChanged();
						onClose();
					}}
				/>
			)}
		</div>
	);
}

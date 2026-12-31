// All of a footballer's clips at a glance.
import { Button } from "@/components/ui/button";
import type { ApiResult, PoolClip } from "@/lib/api";
import { keepClipLinks } from "@/lib/keep-links";
import { useFresh } from "@/lib/use-fresh";
import { useOnChange } from "@/lib/use-on-change";
import { ClipPicture } from "../footballer/ClipTile";
import { StaleNotice } from "./StaleNotice";

export function PageClips({
	footballerId,
	version,
	onRefused,
	onPreview,
}: {
	footballerId: string;
	/** Grows when a clip may have gone or come, so that the list is fetched again. */
	version: number;
	/** Leaves the screen on 401 or 403, and then answers true. */
	onRefused: (result: ApiResult<unknown>) => boolean;
	onPreview: (clip: PoolClip) => void;
}) {
	const { state, refresh, retry } = useFresh<{ clips: PoolClip[] }>(
		`/api/admin/footballers/${footballerId}/clips`,
		onRefused,
		keepClipLinks,
	);
	useOnChange(version, refresh);
	const clips = state.kind === "loaded" ? state.data.clips : null;

	return (
		<>
			{state.kind === "loading" && <p className="text-muted-foreground">Ładowanie…</p>}
			{state.kind === "failed" && (
				<div className="flex flex-col items-start gap-3">
					<p role="alert">Nie udało się pobrać klipów.</p>
					<Button variant="outline" className="h-11" onClick={retry}>
						Spróbuj ponownie
					</Button>
				</div>
			)}
			{state.kind === "loaded" && state.stale && (
				<StaleNotice
					sticky={false}
					text="Nie udało się odświeżyć klipów. To, co widać, może być nieaktualne."
					retrying={state.retrying}
					onRetry={retry}
				/>
			)}
			{clips?.length === 0 && (
				<p className="px-4 py-6 text-center text-sm text-muted-foreground">
					Ten piłkarz nie ma jeszcze klipów.
				</p>
			)}
			{clips && clips.length > 0 && (
				<ul aria-label="Klipy w puli" className="-mx-4 grid grid-cols-3 gap-0.5 md:mx-0 md:grid-cols-[repeat(auto-fill,minmax(112px,1fr))] md:gap-1 md:overflow-hidden md:rounded-lg">
					{clips.map((clip) => (
						<li key={clip.id} className="relative aspect-9/16 overflow-hidden bg-muted">
							<button
								type="button"
								aria-label={`Podgląd: ${clip.name}${clip.removedAt ? ", usunięty przez piłkarza" : ""}`}
								onClick={() => onPreview(clip)}
								className="absolute inset-0"
							>
								<span className={`absolute inset-0 ${clip.removedAt ? "opacity-40" : ""}`}>
									<ClipPicture src={clip.picture} label={clip.name} />
								</span>
								{clip.removedAt && (
									<span className="absolute inset-x-0 bottom-0 line-clamp-2 bg-black/75 px-1 py-0.5 text-[11px] leading-tight text-white">
										Usunięty przez piłkarza
									</span>
								)}
							</button>
						</li>
					))}
				</ul>
			)}
		</>
	);
}

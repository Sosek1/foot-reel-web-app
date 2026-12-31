// All of a footballer's clips at a glance.
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { api, type ApiResult, type PoolClip } from "@/lib/api";
import { ClipPicture } from "../footballer/ClipTile";

type List = { kind: "loading" } | { kind: "failed" } | { kind: "loaded"; clips: PoolClip[] };

export function PageClips({
	footballerId,
	version,
	onRefused,
	onPreview,
}: {
	footballerId: string;
	/** Grows when a clip may have gone, so that the list is fetched again. */
	version: number;
	/** Leaves the screen on 401 or 403, and then answers true. */
	onRefused: (result: ApiResult<unknown>) => boolean;
	onPreview: (clip: PoolClip) => void;
}) {
	const [list, setList] = useState<List>({ kind: "loading" });
	const clipsPath = `/api/admin/footballers/${footballerId}/clips`;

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

	const reload = () => {
		setList({ kind: "loading" });
		load();
	};

	return (
		<>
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
				<ul aria-label="Klipy w puli" className="-mx-4 grid grid-cols-3 gap-0.5 md:mx-0 md:grid-cols-[repeat(auto-fill,minmax(112px,1fr))] md:gap-1 md:overflow-hidden md:rounded-lg">
					{list.clips.map((clip) => (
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

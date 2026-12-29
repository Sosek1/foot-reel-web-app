// Connects the rules of saving a reel to the browser and to React.
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.ts";
import {
	canShareFiles,
	createReelSave,
	saveWay,
	type ReelDownload,
	type ReelSave,
	type ReelSaveSteps,
} from "./reel-save.ts";

async function readFile(
	{ url, name }: ReelDownload,
	onBytes: (bytes: number) => void,
	signal: AbortSignal,
) {
	// The player loaded the reel without asking for CORS, so nothing may come from the cache.
	const response = await fetch(url, { cache: "no-store", signal });
	if (!response.ok || !response.body) return null;
	const reader = response.body.getReader();
	const parts: BlobPart[] = [];
	let bytes = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		parts.push(value);
		bytes += value.byteLength;
		onBytes(bytes);
	}
	return new File(parts, name, { type: "video/mp4" });
}

export function useReelSave({
	orderId,
	reelId,
	covered,
	onGone,
	onRefused,
}: {
	orderId: string;
	reelId: string;
	/** Another screen lies over the order, so no share window may open. */
	covered: boolean;
	onGone: () => void;
	onRefused: (status: 401 | 403) => void;
}) {
	const [{ way, device }] = useState(() =>
		saveWay(navigator.userAgent, navigator.maxTouchPoints, canShareFiles(navigator)),
	);
	const [current, setCurrent] = useState<ReelSave>({ state: "idle" });
	const now = useRef({ covered, onGone, onRefused });
	useEffect(() => {
		now.current = { covered, onGone, onRefused };
	});
	const save = useRef<ReturnType<typeof createReelSave<File>> | null>(null);

	useEffect(
		() => () => {
			save.current?.stop();
			save.current = null;
		},
		[],
	);

	// Made at the first tap. The screen is keyed by the reel, so the IDs do not change under it.
	const own = useCallback(() => {
		const steps: ReelSaveSteps<File> = {
			link: () => api<ReelDownload>(`/api/orders/${orderId}/reel/download`),
			read: readFile,
			share: (file) => navigator.share({ files: [file] }),
			save: (url) => window.location.assign(url),
			tapCounts: () => !now.current.covered && navigator.userActivation?.isActive !== false,
			gone: () => now.current.onGone(),
			refused: (result) => {
				if (!result.ok) now.current.onRefused(result.status as 401 | 403);
			},
		};
		save.current ??= createReelSave({ reelId, apple: device === "apple" }, steps, setCurrent);
		return save.current;
	}, [orderId, reelId, device]);

	return {
		way,
		device,
		current,
		share: useCallback(() => void own().share(), [own]),
		download: useCallback(() => void own().download(), [own]),
		cancel: useCallback(() => own().cancel(), [own]),
	};
}

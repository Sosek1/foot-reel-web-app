import { useCallback, useEffect, useRef, useState } from "react";
import { api, type ApiResult } from "./api.ts";
import { createReelUpload, type ReelUpload, type ReelUploadSteps } from "./reel-upload.ts";
import { frameOf, put } from "./upload-steps.ts";

const path = (orderId: string) => `/api/admin/orders/${orderId}/reel`;

function reelSteps(refused: (result: ApiResult<unknown>) => void): ReelUploadSteps<File> {
	return {
		prepare: (orderId, input) => api(`${path(orderId)}/uploads`, input, "POST"),
		send: (url, file, onProgress, signal) => put(url, file, "video/mp4", signal, onProgress),
		picture: async (url, file, signal) => {
			const frame = await frameOf(file, signal);
			return frame !== null && put(url, frame, "image/jpeg", signal);
		},
		confirm: (orderId, id, input) => api(`${path(orderId)}/${id}`, input, "PUT"),
		remove: (orderId, id) => api(`${path(orderId)}/uploads/${id}`, undefined, "DELETE"),
		refused,
	};
}

/** The reel on its way. It lives above the tabs, as the clips' upload does. */
export function useReelUpload(onRefused: (result: ApiResult<unknown>) => void) {
	const [current, setCurrent] = useState<ReelUpload | null>(null);
	const queue = useRef<ReturnType<typeof createReelUpload<File>> | null>(null);

	useEffect(() => () => queue.current?.stop(), []);

	const own = useCallback(() => {
		queue.current ??= createReelUpload<File>(reelSteps(onRefused), setCurrent);
		return queue.current;
	}, [onRefused]);

	const state = current?.state;
	return {
		current,
		/** Something a closed page would interrupt or lose. */
		unfinished: state === "sending" || state === "publishing" || state === "unclear",
		publishing: state === "publishing",
		start: useCallback((orderId: string, file: File) => void own().start(orderId, file), [own]),
		retry: useCallback(() => void own().retry(), [own]),
		cancel: useCallback(() => own().cancel(), [own]),
		forget: useCallback(() => own().forget(), [own]),
		/** The state at this moment, not at the last render. */
		stateNow: useCallback(() => queue.current?.current()?.state ?? null, []),
	};
}

export type ReelSending = ReturnType<typeof useReelUpload>;

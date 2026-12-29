// What the upload queue does in a real browser: hash, call the API, send the file.
import { api, type ApiResult } from "./api.ts";
import type { UploadSteps } from "./upload.ts";

async function sha256(file: File) {
	const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const PICTURE_SIDE = 640;
const PICTURE_QUALITY = 0.7;

/**
 * The frame at half of the clip's length, its longer side at most 640 px. Null when this browser
 * cannot make one, or when the upload gave up on it.
 */
export function frameOf(file: File, signal: AbortSignal) {
	return new Promise<Blob | null>((resolve) => {
		if (signal.aborted) return resolve(null);
		const video = document.createElement("video");
		const source = URL.createObjectURL(file);
		let finished = false;
		const finish = (picture: Blob | null) => {
			if (finished) return;
			finished = true;
			video.removeAttribute("src");
			video.load();
			URL.revokeObjectURL(source);
			resolve(picture);
		};
		signal.addEventListener("abort", () => finish(null));
		video.muted = true;
		video.playsInline = true;
		video.preload = "auto";
		video.onerror = () => finish(null);
		video.onloadedmetadata = () => {
			if (Number.isFinite(video.duration)) video.currentTime = video.duration / 2;
			else finish(null);
		};
		video.onseeked = () => {
			const { videoWidth: width, videoHeight: height } = video;
			const scale = Math.min(1, PICTURE_SIDE / Math.max(width, height));
			const canvas = document.createElement("canvas");
			canvas.width = Math.round(width * scale);
			canvas.height = Math.round(height * scale);
			const context = canvas.getContext("2d");
			if (!context || canvas.width === 0 || canvas.height === 0) return finish(null);
			context.drawImage(video, 0, 0, canvas.width, canvas.height);
			canvas.toBlob(finish, "image/jpeg", PICTURE_QUALITY);
		};
		video.src = source;
	});
}

/**
 * `XMLHttpRequest`, because `fetch` cannot tell how much was sent. The link is signed for one
 * type, whatever the browser thinks the content is.
 */
export function put(
	url: string,
	content: Blob,
	type: "video/mp4" | "image/jpeg",
	signal: AbortSignal,
	onProgress?: (percent: number) => void,
) {
	return new Promise<boolean>((resolve) => {
		if (signal.aborted) return resolve(false);
		const request = new XMLHttpRequest();
		request.open("PUT", url);
		request.setRequestHeader("Content-Type", type);
		request.upload.onprogress = ({ lengthComputable, loaded, total }) => {
			if (lengthComputable) onProgress?.(Math.floor((loaded / total) * 100));
		};
		request.onload = () => resolve(request.status >= 200 && request.status < 300);
		request.onerror = request.onabort = () => resolve(false);
		signal.addEventListener("abort", () => request.abort());
		request.send(content);
	});
}

export function uploadSteps(
	clipsPath: string,
	refused: (result: ApiResult<unknown>) => void,
): UploadSteps<File> {
	return {
		hash: sha256,
		prepare: (input) => api(`${clipsPath}/uploads`, input, "POST"),
		send: (url, file, onProgress, signal) => put(url, file, "video/mp4", signal, onProgress),
		picture: async (url, file, signal) => {
			const frame = await frameOf(file, signal);
			return frame !== null && put(url, frame, "image/jpeg", signal);
		},
		confirm: (id, input) => api(`${clipsPath}/${id}`, input, "PUT"),
		remove: (id) => api(`${clipsPath}/uploads/${id}`, undefined, "DELETE"),
		refused,
	};
}

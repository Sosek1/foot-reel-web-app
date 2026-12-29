// What the upload queue does in a real browser: hash, call the API, send the file.
import { api, type ApiResult } from "./api.ts";
import type { UploadSteps } from "./upload.ts";

async function sha256(file: File) {
	const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const PICTURE_SIDE = 640;
const PICTURE_QUALITY = 0.7;

/** How long a seek may take before the frame already on hand is used instead. */
const SEEK_MS = 3000;
const FRAME_RETRY_MS = 100;

/** The current frame, or null when there is none to draw yet: the canvas then stays transparent. */
function drawn(video: HTMLVideoElement) {
	const { videoWidth: width, videoHeight: height } = video;
	const scale = Math.min(1, PICTURE_SIDE / Math.max(width, height));
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(width * scale);
	canvas.height = Math.round(height * scale);
	const context = canvas.getContext("2d");
	if (!context || canvas.width === 0 || canvas.height === 0) return null;
	context.drawImage(video, 0, 0, canvas.width, canvas.height);
	const [, , , alpha] = context.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data;
	return alpha ? canvas : null;
}

/**
 * The frame at half of the clip's length, its longer side at most 640 px. Null when this browser
 * cannot make one, or when the upload gave up on it.
 *
 * On an iPhone, browsers other than Safari load only a video's metadata, whatever `preload` says,
 * and a seek made then never ends. `autoplay` makes them load the rest, also in Low Power Mode,
 * where nothing plays. So the seek waits for the first frame.
 */
export function frameOf(file: File, signal: AbortSignal) {
	return new Promise<Blob | null>((resolve) => {
		if (signal.aborted) return resolve(null);
		const video = document.createElement("video");
		const source = URL.createObjectURL(file);
		let timer: ReturnType<typeof setTimeout> | undefined;
		let finished = false;
		const finish = (picture: Blob | null) => {
			if (finished) return;
			finished = true;
			clearTimeout(timer);
			video.remove();
			video.removeAttribute("src");
			video.load();
			URL.revokeObjectURL(source);
			resolve(picture);
		};
		/** Safari can end a seek a moment before it has the frame, so this tries until it is there. */
		const draw = () => {
			if (finished) return;
			const canvas = drawn(video);
			if (canvas) canvas.toBlob(finish, "image/jpeg", PICTURE_QUALITY);
			else timer = setTimeout(draw, FRAME_RETRY_MS);
		};
		const drawIn = (ms: number) => {
			clearTimeout(timer);
			timer = setTimeout(draw, ms);
		};
		signal.addEventListener("abort", () => finish(null));
		video.muted = true;
		video.playsInline = true;
		video.autoplay = true;
		video.preload = "auto";
		// In the page, because a browser may not decode a video that is not; and out of sight.
		video.setAttribute("aria-hidden", "true");
		video.style.cssText =
			"position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none";
		video.onerror = () => finish(null);
		video.onloadeddata = () => {
			video.pause();
			if (!Number.isFinite(video.duration)) return drawIn(0);
			video.onseeked = () => {
				video.onseeked = null;
				drawIn(FRAME_RETRY_MS);
			};
			drawIn(SEEK_MS);
			video.currentTime = video.duration / 2;
		};
		video.src = source;
		document.body.append(video);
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

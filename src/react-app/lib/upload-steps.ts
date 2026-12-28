// What the upload queue does in a real browser: hash, call the API, send the file.
import { api, type ApiResult } from "./api.ts";
import type { UploadSteps } from "./upload.ts";

async function sha256(file: File) {
	const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** `XMLHttpRequest`, because `fetch` cannot tell how much was sent. */
function put(url: string, file: File, onProgress: (percent: number) => void, signal: AbortSignal) {
	return new Promise<boolean>((resolve) => {
		if (signal.aborted) return resolve(false);
		const request = new XMLHttpRequest();
		request.open("PUT", url);
		// The link is signed for this type, whatever the browser thinks the file is.
		request.setRequestHeader("Content-Type", "video/mp4");
		request.upload.onprogress = ({ lengthComputable, loaded, total }) => {
			if (lengthComputable) onProgress(Math.floor((loaded / total) * 100));
		};
		request.onload = () => resolve(request.status >= 200 && request.status < 300);
		request.onerror = request.onabort = () => resolve(false);
		signal.addEventListener("abort", () => request.abort());
		request.send(file);
	});
}

export function uploadSteps(
	clipsPath: string,
	refused: (result: ApiResult<unknown>) => void,
): UploadSteps<File> {
	return {
		hash: sha256,
		prepare: (input) => api(`${clipsPath}/uploads`, input, "POST"),
		send: put,
		confirm: (id, input) => api(`${clipsPath}/${id}`, input, "PUT"),
		refused,
	};
}

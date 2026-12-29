// The one place that signs links to R2 and reaches the bucket through the binding.
// Never log a key or a link: a signed link works for anyone who has it.
import { AwsClient } from "aws4fetch";
import { TIMED_OUT, withTimeout } from "../auth/timeout.ts";

const TIME_LIMIT_MS = 10_000;
const LINK_LIFETIME_S = 3600;
export const CLIP_TYPE = "video/mp4";
export const PICTURE_TYPE = "image/jpeg";

export type StorageError = "storage_unavailable";

/** Built only from IDs, so nothing a user typed ever reaches a key. */
export const clipKey = (footballerId: string, clipId: string) =>
	`footballers/${footballerId}/${clipId}.mp4`;

/** The small picture of a clip, beside its file. */
export const pictureKey = (footballerId: string, clipId: string) =>
	`footballers/${footballerId}/${clipId}.jpg`;

/** A reel's order is in its key, so a file sent for one order cannot be confirmed for another. */
export const reelKey = (footballerId: string, orderId: string, reelId: string) =>
	`footballers/${footballerId}/reels/${orderId}/${reelId}.mp4`;

export const reelPictureKey = (footballerId: string, orderId: string, reelId: string) =>
	`footballers/${footballerId}/reels/${orderId}/${reelId}.jpg`;

/**
 * The header that makes a browser save a file under this name. A name can hold anything, so it
 * goes in encoded: also the marks `encodeURIComponent` leaves alone, and half a character, on which
 * it would throw.
 */
export function attachment(name: string, fallback = "clip.mp4") {
	const encoded = encodeURIComponent(name.replace(/\p{Surrogate}/gu, "\uFFFD")).replace(
		/['()*]/g,
		(mark) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`,
	);
	// The fallback goes in as it is, so it has to be a plain name made by the code.
	return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

/** Only the error's name: messages can hold keys and addresses. */
function failed(operation: string, error?: unknown): StorageError {
	const reason = error === undefined ? "did not answer in time" : (error as Error).name;
	console.error(`R2 failed: ${operation}`, reason);
	return "storage_unavailable";
}

async function limited<T>(operation: string, work: () => Promise<T>): Promise<T | StorageError> {
	try {
		const result = await withTimeout(work(), TIME_LIMIT_MS);
		return result === TIMED_OUT ? failed(operation) : result;
	} catch (error) {
		return failed(operation, error);
	}
}

export function createStorage(env: Env) {
	async function sign(
		key: string,
		method: "GET" | "PUT",
		headers: Record<string, string>,
		query: Record<string, string> = {},
	) {
		const signer = new AwsClient({
			accessKeyId: env.R2_ACCESS_KEY_ID,
			secretAccessKey: env.R2_SECRET_ACCESS_KEY,
			// Named, because the local address does not look like R2's.
			service: "s3",
			region: "auto",
		});
		const url = new URL(`${env.R2_S3_URL}/${key}`);
		url.searchParams.set("X-Amz-Expires", String(LINK_LIFETIME_S));
		for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
		const signed = await signer.sign(url.toString(), {
			method,
			headers,
			// `allHeaders` ties the link to Content-Type, which is otherwise left unsigned.
			aws: { signQuery: true, allHeaders: true },
		});
		// A space is signed as `%20` but written as `+`, which the bucket may take for a plus. A real
		// plus is `%2B` here.
		return signed.url.replaceAll("+", "%20");
	}

	return {
		/** A link that takes one file of this type at this key. */
		signPut: (key: string, type: typeof CLIP_TYPE | typeof PICTURE_TYPE) =>
			limited("sign put", () => sign(key, "PUT", { "content-type": type })),
		signGet: (key: string) => limited("sign get", () => sign(key, "GET", {})),
		/** A link that makes the browser save the file under this name. */
		signDownload: (key: string, name: string, fallback?: string) =>
			limited("sign download", () =>
				sign(key, "GET", {}, { "response-content-disposition": attachment(name, fallback) }),
			),
		/** The object's size, or null when there is no object. */
		head: (key: string) =>
			limited("head", async () => {
				const object = await env.CLIPS.head(key);
				return object ? { size: object.size } : null;
			}),
		delete: (key: string) =>
			limited("delete", async () => {
				await env.CLIPS.delete(key);
				return "deleted" as const;
			}),
	};
}

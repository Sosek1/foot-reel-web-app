// A stand-in for the R2 bucket: the binding's `head`, `put` and `delete`, and a signed PUT and GET.
export type R2Operation = "upload" | "download" | "head" | "delete";

/**
 * "hang" never answers. For a download, "refused" is a link the bucket does not accept and
 * "no_header" an answer that ignores the name asked for.
 */
export type R2Fault = "error" | "hang" | "refused" | "no_header";

export function createFakeR2(accessKeyId = "local-key") {
	/** Key to size in bytes: no test needs the content. */
	const objects = new Map<string, number>();
	/** For every key, or for one: "delete" or "delete <key>". */
	const faults = new Map<R2Operation | `${R2Operation} ${string}`, R2Fault>();
	const calls: { operation: R2Operation; key: string }[] = [];

	async function run<T>(operation: R2Operation, key: string, work: () => T): Promise<T> {
		calls.push({ operation, key });
		const fault = faults.get(`${operation} ${key}`) ?? faults.get(operation);
		if (fault === "hang") return new Promise<T>(() => {});
		if (fault === "error") throw new Error(`R2 ${operation} failed`);
		return work();
	}

	const binding = {
		head: (key: string) =>
			run("head", key, () => {
				const size = objects.get(key);
				return size === undefined ? null : { size };
			}),
		delete: (key: string) =>
			run("delete", key, () => {
				objects.delete(key);
			}),
	};

	const answer = (status: number) => new Response(null, { status });

	/** A signed GET, which names the file when the link asks it to, as R2 does. */
	async function download(key: string, params: URLSearchParams): Promise<Response> {
		const fault = faults.get(`download ${key}`) ?? faults.get("download");
		return run("download", key, () => {
			if (fault === "refused") return answer(403);
			if (!objects.has(key)) return answer(404);
			const name = fault === "no_header" ? null : params.get("response-content-disposition");
			return new Response("check", {
				status: 200,
				headers: name === null ? {} : { "content-disposition": name },
			});
		});
	}

	/** The S3 address: takes a signed PUT and GET, and refuses one signed with another key. */
	async function handle(request: Request): Promise<Response> {
		const url = new URL(request.url);
		const key = url.pathname.split("/").slice(2).join("/");
		const signedBy = url.searchParams.get("X-Amz-Credential")?.split("/")[0];
		if (signedBy !== accessKeyId) return answer(403);
		if (request.method === "GET") return download(key, url.searchParams);
		if (request.method !== "PUT") return answer(403);
		const body = await request.arrayBuffer();
		await run("upload", key, () => {
			objects.set(key, body.byteLength);
		});
		return answer(200);
	}

	return { binding, fetch: handle, objects, faults, calls };
}

export type FakeR2 = ReturnType<typeof createFakeR2>;

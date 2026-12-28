export type User = { id: string; email: string; name: string; role: "footballer" | "admin" };

/** `error` is the API's code, or "network" when the server could not be reached. */
export type ApiResult<T> =
	| { ok: true; data: T }
	| { ok: false; status: number; error: string };

export async function api<T>(path: string, body?: unknown, method = "GET"): Promise<ApiResult<T>> {
	let response: Response;
	try {
		response = await fetch(path, {
			method,
			headers: method === "GET" ? undefined : { "content-type": "application/json" },
			body: body === undefined ? undefined : JSON.stringify(body),
		});
	} catch {
		return { ok: false, status: 0, error: "network" };
	}

	const data: unknown = response.status === 204 ? null : await response.json().catch(() => undefined);
	if (response.ok && data !== undefined) return { ok: true, data: data as T };
	const error = (data as { error?: unknown } | null | undefined)?.error;
	return {
		ok: false,
		status: response.status,
		error: typeof error === "string" ? error : "auth_unavailable",
	};
}

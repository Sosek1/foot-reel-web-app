export type User = { id: string; email: string; name: string; role: "footballer" | "admin" };

/** `error` is the API's code, or "network" when the server could not be reached. */
export type ApiResult<T> =
	| { ok: true; data: T }
	| { ok: false; status: number; error: string };

/** Longer than the Worker's own limits add up to, so only a dead connection gets here. */
const TIME_LIMIT_MS = 60_000;

export async function api<T>(
	path: string,
	body?: unknown,
	method = "GET",
	/** `keepalive` lets a small request finish after the page is closed. */
	options: { keepalive?: boolean } = {},
): Promise<ApiResult<T>> {
	let response: Response;
	try {
		response = await fetch(path, {
			method,
			headers: method === "GET" ? undefined : { "content-type": "application/json" },
			body: body === undefined ? undefined : JSON.stringify(body),
			signal: AbortSignal.timeout(TIME_LIMIT_MS),
			...options,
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

export type Footballer = { id: string; name: string; email: string };

/** The account may or may not have changed: the request got no clear answer. */
export const isUnclear = (result: ApiResult<unknown>) =>
	!result.ok && (result.status === 0 || result.status >= 500);

export type Clip = { id: string; name: string; size: number; createdAt: string };

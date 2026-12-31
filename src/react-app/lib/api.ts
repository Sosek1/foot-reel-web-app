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

type Counts = { waiting: number; reels: number; clips: number };

/** A footballer on the administrator's list: orders without and with a reel, and clips kept. */
export type ListedFootballer = Footballer & Counts;

/** An owner of orders whose account is no longer a footballer's. */
export type UnknownFootballer = { id: string } & Counts;

export type FootballerList = { footballers: ListedFootballer[]; unknown: UnknownFootballer[] };

/** The account may or may not have changed: the request got no clear answer. */
export const isUnclear = (result: ApiResult<unknown>) =>
	!result.ok && (result.status === 0 || result.status >= 500);

export type Clip = {
	id: string;
	name: string;
	size: number;
	createdAt: string;
	/** When the footballer removed it, or null. */
	removedAt: string | null;
};

/** A null name is an account that is no longer a footballer's. */
export type OrderSender = { id: string; name: string | null };

/** Who a footballer's page is about: name and e-mail are null for an account that is not one. */
export type PageFootballer = { id: string; name: string | null; email: string | null };

/** One of a footballer's orders, as their page shows it. */
export type FootballerOrder = {
	id: string;
	createdAt: string;
	notes: string;
	clipCount: number;
	/** Links to pictures of its first clips, any of which may not be there. */
	pictures: string[];
	reel: { id: string; picture: string } | null;
};

export type AdminOrder = {
	id: string;
	footballer: OrderSender;
	createdAt: string;
	notes: string;
	/** Name and picture are null for a clip that is no longer in the pool, which has no note either. */
	clips: {
		id: string;
		name: string | null;
		picture: string | null;
		/** The footballer's note as it is now, empty when there is none. */
		note: string;
		/** Only when the note was written after the order was sent. */
		noteChangedAt: string | null;
	}[];
	reel: { id: string; name: string; size: number; createdAt: string; picture: string } | null;
};

/** A clip in the administrator's pool, with a link to its picture and what the footballer did with it. */
export type PoolClip = Clip & {
	picture: string;
	/** Saved by the footballer. */
	marked: boolean;
	/** In an order the footballer sent. */
	inReel: boolean;
	/** Played on the footballer's screen at least once. */
	watched: boolean;
	/** The footballer's note on the clip, empty when there is none. */
	note: string;
};

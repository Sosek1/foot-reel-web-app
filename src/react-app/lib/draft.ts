// The rules of the unsent order: picks and notes are kept until the server has the order, and one
// draft never becomes two orders. It knows neither React nor the network.
import type { ApiResult } from "./api.ts";

export type Order = {
	id: string;
	clipIds: string[];
	notes: string;
	createdAt: string;
	/** The finished reel, with a link to its picture, which may not be there. */
	reel: { id: string; picture: string } | null;
};

type Draft = {
	/** Made on the phone: the order's ID, so that a repeat is the same order. */
	id: string;
	clipIds: string[];
	notes: string;
	/** A send was started and its answer is not known, or was a failure. */
	attempted: boolean;
};

export type DraftSnapshot = Draft & { status: "idle" | "sending" | "offline" | "failed" };

export type SendOutcome = { kind: "sent"; order: Order } | { kind: "clips_gone" } | { kind: "kept" };

type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function read(text: string | null | undefined): Draft | null {
	if (!text) return null;
	try {
		const value = JSON.parse(text) as Partial<Draft> | null;
		if (!value || typeof value.id !== "string" || typeof value.notes !== "string") return null;
		if (!Array.isArray(value.clipIds)) return null;
		const clipIds = value.clipIds.filter((id) => typeof id === "string");
		return { id: value.id, clipIds, notes: value.notes, attempted: value.attempted === true };
	} catch {
		return null;
	}
}

export function createDraft({
	account,
	storage,
	newId,
	send,
	fetchOrders,
	run,
	onSent,
	onRefused,
}: {
	account: string;
	storage: DraftStorage | null;
	newId: () => string;
	send: (id: string, clipIds: string[], notes: string) => Promise<ApiResult<{ order: Order }>>;
	fetchOrders: () => Promise<ApiResult<{ orders: Order[] }>>;
	/** The queue shared with saving clips. */
	run: <T>(job: () => Promise<T>) => Promise<T>;
	onSent: (order: Order) => void;
	onRefused: (status: 401 | 403) => void;
}) {
	const key = `foot-reel-draft:${account}`;
	const empty = (): Draft => ({ id: newId(), clipIds: [], notes: "", attempted: false });

	/** Storage may be blocked or full; the draft then lasts as long as the page. */
	function attempt<T>(work: (store: DraftStorage) => T): T | undefined {
		try {
			return storage ? work(storage) : undefined;
		} catch {
			return undefined;
		}
	}

	let draft = read(attempt((store) => store.getItem(key))) ?? empty();
	let status: DraftSnapshot["status"] = "idle";
	let snapshot: DraftSnapshot | null = null;
	const listeners = new Set<() => void>();
	const sending = () => status === "sending";

	function changed() {
		snapshot = null;
		for (const listener of listeners) listener();
	}

	/** Every change is stored at once; an empty draft leaves nothing behind. */
	function update(next: Draft) {
		draft = next;
		if (next.clipIds.length === 0 && next.notes === "" && !next.attempted) {
			attempt((store) => store.removeItem(key));
		} else {
			attempt((store) => store.setItem(key, JSON.stringify(next)));
		}
		changed();
	}

	/** The server has the order. What the draft holds beyond it stays, as a new draft. */
	function sent(order: Order) {
		const extra = draft.clipIds.filter((id) => !order.clipIds.includes(id));
		const notes = draft.notes.trim() === order.notes ? "" : draft.notes;
		status = "idle";
		update({ ...empty(), clipIds: extra, notes });
		onSent(order);
	}

	async function deliver(): Promise<SendOutcome> {
		const { id, clipIds, notes } = draft;
		const result = await send(id, clipIds, notes);
		if (result.ok) {
			sent(result.data.order);
			return { kind: "sent", order: result.data.order };
		}
		if (result.error === "clips_gone") {
			status = "idle";
			update({ ...draft, attempted: false });
			return { kind: "clips_gone" };
		}
		status = result.status === 0 ? "offline" : "failed";
		if (result.error === "id_taken") update({ ...draft, id: newId(), attempted: false });
		else changed();
		if (result.status === 401 || result.status === 403) onRefused(result.status);
		return { kind: "kept" };
	}

	return {
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		/** The same object until something changes. */
		snapshot(): DraftSnapshot {
			snapshot ??= { ...draft, status };
			return snapshot;
		},
		toggle(clipId: string) {
			const clipIds = draft.clipIds.includes(clipId)
				? draft.clipIds.filter((id) => id !== clipId)
				: [...draft.clipIds, clipId];
			update({ ...draft, clipIds });
		},
		pick(clipIds: string[]) {
			update({ ...draft, clipIds });
		},
		setNotes(notes: string) {
			update({ ...draft, notes });
		},
		/** Puts the picks in the pool's order and drops those no longer saved or in the pool. */
		keep(pool: string[], saved: ReadonlySet<string>) {
			const picked = new Set(draft.clipIds);
			const clipIds = pool.filter((id) => picked.has(id) && saved.has(id));
			if (clipIds.join() !== draft.clipIds.join()) update({ ...draft, clipIds });
		},
		/** Once: an unclear answer is not repeated by itself. */
		async send(): Promise<SendOutcome> {
			if (sending() || draft.clipIds.length === 0) return { kind: "kept" };
			status = "sending";
			// Stored before the request: a page closed meanwhile must know that it may have arrived.
			update({ ...draft, attempted: true });
			return run(deliver);
		},
		/** An attempted draft that is among the orders was sent. Answers with that order. */
		async check(): Promise<Order | null> {
			if (!draft.attempted || sending()) return null;
			const { id } = draft;
			const result = await fetchOrders();
			// A send started meanwhile gets the stored order back by itself.
			if (!result.ok || draft.id !== id || sending()) return null;
			const order = result.data.orders.find((one) => one.id === id);
			if (order) sent(order);
			// Nothing is left to repeat. The ID stays, in case the order is still on its way.
			else if (draft.clipIds.length === 0) update({ ...draft, attempted: false });
			return order ?? null;
		},
	};
}

// The only place that talks to the `reels` table. The database refuses a reel whose footballer is
// not the order's, and lets the Worker add, read and delete a reel, never change one.
import { createDb, failed, limited, readAll, type TableError } from "../db.ts";

export type ReelRow = {
	id: string;
	footballer_id: string;
	order_id: string;
	original_name: string;
	size_bytes: number;
};

export type StoredReelRow = ReelRow & { created_at: string };

export function createReelsTable(env: Env) {
	const client = createDb(env);
	const reels = () => client.from("reels");

	/** Newest first: the first one of an order is the order's reel. */
	const list = (operation: string, footballerId: string, orderId?: string) =>
		readAll<StoredReelRow>(operation, (from, to) => {
			const own = reels().select("*").eq("footballer_id", footballerId);
			return (orderId === undefined ? own : own.eq("order_id", orderId))
				.order("created_at", { ascending: false })
				.order("id", { ascending: false })
				.range(from, to);
		});

	return {
		/** Whosever and for whichever order, or null: the caller checks. */
		async find(id: string): Promise<StoredReelRow | null | TableError> {
			const result = await limited("find reel", reels().select("*").eq("id", id).limit(1));
			if (typeof result === "string") return result;
			if (result.error) return failed("find reel", result.error, result.status);
			return (result.data[0] as StoredReelRow | undefined) ?? null;
		},
		listOrder: (footballerId: string, orderId: string) =>
			list("list order's reels", footballerId, orderId),
		listFootballer: (footballerId: string) => list("list reels", footballerId),
		/** The order of every footballer's every reel, so an order with two is named twice. */
		listAll: () =>
			readAll<Pick<StoredReelRow, "order_id">>("list all reels", (from, to) =>
				reels()
					.select("order_id")
					.order("created_at", { ascending: false })
					.order("id", { ascending: false })
					.range(from, to),
			),
		async insert(row: ReelRow): Promise<"inserted" | "taken" | "unknown_order" | TableError> {
			const result = await limited("insert reel", reels().insert(row));
			if (typeof result === "string") return result;
			if (!result.error) return "inserted";
			if (result.error.code === "23505") return "taken";
			if (result.error.code === "23503") return "unknown_order";
			return failed("insert reel", result.error, result.status);
		},
		async delete(footballerId: string, id: string): Promise<"deleted" | TableError> {
			const result = await limited(
				"delete reel",
				reels().delete().eq("footballer_id", footballerId).eq("id", id),
			);
			if (typeof result === "string") return result;
			return result.error ? failed("delete reel", result.error, result.status) : "deleted";
		},
		/** Reads at most one row, to prove that the table can be read. */
		async probe(): Promise<"ok" | TableError> {
			const result = await limited("probe reels", reels().select("*").limit(1));
			if (typeof result === "string") return result;
			return result.error ? failed("probe reels", result.error, result.status) : "ok";
		},
	};
}

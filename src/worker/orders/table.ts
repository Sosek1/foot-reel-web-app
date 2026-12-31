// The only place that talks to the `orders` table. The database lets the Worker add and read an
// order, never change or delete one.
import type { PostgrestError } from "@supabase/supabase-js";
import { createDb, failed, limited, readAll, type TableError } from "../db.ts";

export type OrderRow = {
	id: string;
	footballer_id: string;
	clip_ids: string[];
	notes: string;
};

export type StoredOrderRow = OrderRow & { created_at: string };

export function createOrdersTable(env: Env) {
	const client = createDb(env);
	const orders = () => client.from("orders");

	/** Whether the query found a row. */
	async function any(
		operation: string,
		query: PromiseLike<{ data: unknown[] | null; error: PostgrestError | null; status: number }>,
	): Promise<boolean | TableError> {
		const result = await limited(operation, query);
		if (typeof result === "string") return result;
		if (result.error) return failed(operation, result.error, result.status);
		return (result.data?.length ?? 0) > 0;
	}

	return {
		/** Whoever's it is, or null: the caller checks the owner. */
		async find(id: string): Promise<StoredOrderRow | null | TableError> {
			const result = await limited("find order", orders().select("*").eq("id", id).limit(1));
			if (typeof result === "string") return result;
			if (result.error) return failed("find order", result.error, result.status);
			return (result.data[0] as StoredOrderRow | undefined) ?? null;
		},
		/** The footballer's orders, newest first. */
		list: (footballerId: string) =>
			readAll<StoredOrderRow>("list orders", (from, to) =>
				orders()
					.select("*")
					.eq("footballer_id", footballerId)
					.order("created_at", { ascending: false })
					.order("id")
					.range(from, to),
			),
		/** Every footballer's orders, newest first. */
		listAll: () =>
			readAll<StoredOrderRow>("list all orders", (from, to) =>
				orders()
					.select("*")
					.order("created_at", { ascending: false })
					.order("id")
					.range(from, to),
			),
		/** Whose every order is, for counting. */
		listOwners: () =>
			readAll<Pick<OrderRow, "id" | "footballer_id">>("list order owners", (from, to) =>
				orders().select("id,footballer_id").order("id").range(from, to),
			),
		async insert(row: OrderRow): Promise<"inserted" | "taken" | "unknown_footballer" | TableError> {
			const result = await limited("insert order", orders().insert(row));
			if (typeof result === "string") return result;
			if (!result.error) return "inserted";
			if (result.error.code === "23505") return "taken";
			if (result.error.code === "23503") return "unknown_footballer";
			return failed("insert order", result.error, result.status);
		},
		/** Whether any order of the footballer holds this clip. */
		includes: (footballerId: string, clipId: string) =>
			any(
				"find clip in orders",
				orders()
					.select("id")
					.eq("footballer_id", footballerId)
					.contains("clip_ids", [clipId])
					.limit(1),
			),
		/** Reads at most one row, to prove that the table can be read. */
		async probe(): Promise<"ok" | TableError> {
			const result = await any("probe orders", orders().select("id").limit(1));
			return typeof result === "string" ? result : "ok";
		},
		/** "refused" is the right answer: nobody was granted the change of an order. */
		async tryUpdate(id: string): Promise<"refused" | "allowed" | TableError> {
			const result = await limited(
				"check order update",
				orders().update({ notes: "" }).eq("id", id),
			);
			if (typeof result === "string") return result;
			if (!result.error) return "allowed";
			return result.error.code === "42501"
				? "refused"
				: failed("check order update", result.error, result.status);
		},
	};
}

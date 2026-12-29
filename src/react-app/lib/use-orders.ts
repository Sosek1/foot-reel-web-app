// The footballer's sent orders, as the server has them now.
import { useCallback, useRef, useState } from "react";
import { api } from "./api.ts";
import type { Order } from "./draft.ts";

export type OrderList =
	| { kind: "loading" }
	| { kind: "failed" }
	| { kind: "ready"; orders: Order[] };

export function useOrders(
	onRefused: (status: 401 | 403) => void,
	onOrders: (orders: Order[]) => void,
) {
	const [list, setList] = useState<OrderList>({ kind: "loading" });
	const newest = useRef(0);

	/** A list that is already there stays when this one cannot be had. */
	const load = useCallback(() => {
		const own = ++newest.current;
		setList((old) => (old.kind === "failed" ? { kind: "loading" } : old));
		void api<{ orders: Order[] }>("/api/orders").then((result) => {
			// An older answer may not know the order that was just sent.
			if (own !== newest.current) return;
			if (result.ok) {
				setList({ kind: "ready", orders: result.data.orders });
				onOrders(result.data.orders);
			} else if (result.status === 401 || result.status === 403) onRefused(result.status);
			else setList((old) => (old.kind === "ready" ? old : { kind: "failed" }));
		});
	}, [onOrders, onRefused]);

	return { list, load };
}

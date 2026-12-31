import { useEffect, useState, useSyncExternalStore } from "react";
import { api, type ApiResult } from "./api.ts";
import { createFresh } from "./fresh.ts";

/**
 * What a path gives, loaded once and refreshed when the browser tab is come back to. The caller
 * names the other moments with `refresh`.
 */
export function useFresh<T>(path: string, onRefused: (result: ApiResult<unknown>) => boolean) {
	// The path and `onRefused` are fixed for the life of the component.
	const [fresh] = useState(() => {
		const source = createFresh<T>(() => api<T>(path), onRefused);
		return { ...source, refresh: () => source.load(false) };
	});
	const state = useSyncExternalStore(fresh.subscribe, fresh.snapshot);

	useEffect(() => {
		fresh.load(true);
		const shown = () => {
			if (document.visibilityState === "visible") fresh.refresh();
		};
		document.addEventListener("visibilitychange", shown);
		return () => document.removeEventListener("visibilitychange", shown);
	}, [fresh]);

	return { state, refresh: fresh.refresh, retry: fresh.retry, anew: fresh.anew };
}

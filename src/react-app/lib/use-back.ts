import { useEffect, useState, useSyncExternalStore } from "react";
import { createBack } from "@/lib/back";

/** The screens over the tabs, closed by the phone's Back as well as by their own buttons. */
export function useBack<Screen>() {
	const [back] = useState(() => createBack<Screen>(window.history));
	useEffect(() => {
		const popped = (event: PopStateEvent) => back.popped(event.state);
		window.addEventListener("popstate", popped);
		return () => window.removeEventListener("popstate", popped);
	}, [back]);
	return { back, screens: useSyncExternalStore(back.subscribe, back.snapshot) };
}

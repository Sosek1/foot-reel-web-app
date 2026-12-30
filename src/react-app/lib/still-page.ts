import { useLayoutEffect } from "react";

/**
 * Keeps the page still while the screen that asks is shown: a pull never scrolls or reloads it.
 * On <html>, so that it covers the whole page.
 */
export function useStillPage() {
	useLayoutEffect(() => {
		const root = document.documentElement;
		root.style.overscrollBehavior = "none";
		return () => {
			root.style.overscrollBehavior = "";
		};
	}, []);
}

import { useLayoutEffect } from "react";

/**
 * Darkens the page while the screen that asks is shown, and leaves it light again afterwards, as
 * the login screen is. On <html>, so no white shows at the edges. The page itself never scrolls or
 * reloads by a pull.
 */
export function useDarkPage() {
	useLayoutEffect(() => {
		const root = document.documentElement;
		root.classList.add("dark");
		root.style.colorScheme = "dark";
		root.style.overscrollBehavior = "none";
		return () => {
			root.classList.remove("dark");
			root.style.colorScheme = "";
			root.style.overscrollBehavior = "";
		};
	}, []);
}

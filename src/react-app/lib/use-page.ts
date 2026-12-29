import { useSyncExternalStore } from "react";

const onVisibility = (change: () => void) => {
	document.addEventListener("visibilitychange", change);
	return () => document.removeEventListener("visibilitychange", change);
};

/** Whether another app or tab lies over this page. */
export const usePageHidden = () =>
	useSyncExternalStore(onVisibility, () => document.visibilityState === "hidden");

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

import { useEffect, useState } from "react";

/** The part of the screen the phone's keyboard leaves visible. */
export function useVisibleArea() {
	const [area, setArea] = useState<{ top: number; height: number }>();
	useEffect(() => {
		const view = window.visualViewport;
		if (!view) return;
		const measure = () => setArea({ top: view.offsetTop, height: view.height });
		measure();
		view.addEventListener("resize", measure);
		view.addEventListener("scroll", measure);
		return () => {
			view.removeEventListener("resize", measure);
			view.removeEventListener("scroll", measure);
		};
	}, []);
	return area;
}

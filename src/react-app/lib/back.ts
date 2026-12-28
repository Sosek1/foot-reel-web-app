// Screens over the clips, each with one entry in the browser's history, so that the phone's Back
// closes the top one instead of leaving the app. The address never changes.

type BackHistory = Pick<History, "pushState" | "go" | "back">;

export function createBack<Screen>(history: BackHistory) {
	let screens: readonly Screen[] = [];
	/** Moves of our own, whose arrival closes nothing. */
	let own = 0;
	let blocked = false;
	const listeners = new Set<() => void>();

	function show(next: readonly Screen[]) {
		screens = next;
		for (const listener of listeners) listener();
	}

	const push = () => history.pushState({ footReel: true }, "");

	function drop(entries: number) {
		if (entries === 0) return;
		own++;
		history.go(-entries);
	}

	return {
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		snapshot: () => screens,
		open(screen: Screen) {
			push();
			show([...screens, screen]);
		},
		/** The screens' own back and close buttons go the same way as the phone's. */
		close() {
			if (!blocked && screens.length > 0) history.back();
		},
		/** The `popstate` event. */
		popped() {
			if (own > 0) own--;
			else if (screens.length === 0) return;
			else if (blocked) push();
			else show(screens.slice(0, -1));
		},
		/** While an order is on its way the screen stays. */
		block(value: boolean) {
			blocked = value;
		},
		replace(screen: Screen) {
			if (screens.length === 0) push();
			else drop(screens.length - 1);
			show([screen]);
		},
		clear() {
			drop(screens.length);
			show([]);
		},
	};
}

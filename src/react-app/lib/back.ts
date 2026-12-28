// Screens over the clips, each with one entry in the browser's history, so that the phone's Back
// closes the top one instead of leaving the app. The address never changes.

type BackHistory = Pick<History, "pushState" | "go" | "back" | "state">;

/** An entry's place among ours, from 1; 0 for one that is not ours. */
function placeOf(state: unknown) {
	const place = (state as { footReel?: unknown } | null)?.footReel;
	return typeof place === "number" ? place : 0;
}

export function createBack<Screen>(history: BackHistory) {
	let screens: readonly Screen[] = [];
	/** The entry beneath all screens. After a reload it may be one left from before. */
	let base = placeOf(history.state);
	/** Moves of our own, whose arrival closes nothing. */
	let own = 0;
	let blocked = false;
	const listeners = new Set<() => void>();

	function show(next: readonly Screen[]) {
		screens = next;
		for (const listener of listeners) listener();
	}

	const push = (place: number) => history.pushState({ footReel: place }, "");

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
			push(base + screens.length + 1);
			show([...screens, screen]);
		},
		/** The screens' own back and close buttons go the same way as the phone's. */
		close() {
			if (!blocked && screens.length > 0) history.back();
		},
		/** The `popstate` event, with the state of the entry it led to. */
		popped(state: unknown) {
			if (own > 0) {
				own--;
				return;
			}
			const place = placeOf(state);
			const top = base + screens.length;
			// Forward, to a screen that was closed: it stays closed.
			if (place > top) drop(place - top);
			else if (blocked) for (let next = place + 1; next <= top; next++) push(next);
			else {
				base = Math.min(base, place);
				if (place < top) show(screens.slice(0, place - base));
			}
		},
		/** While an order is on its way the screen stays. */
		block(value: boolean) {
			blocked = value;
		},
		replace(screen: Screen) {
			if (screens.length === 0) push(base + 1);
			else drop(screens.length - 1);
			show([screen]);
		},
		clear() {
			drop(screens.length);
			show([]);
		},
	};
}

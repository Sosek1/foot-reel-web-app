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
	/**
	 * Screens shown already whose entry is not there yet: a push made while a close is on its way
	 * would land beneath all screens.
	 */
	let unpushed = 0;
	/** A close is on its way. A second tap before it arrives must not close the screen beneath. */
	let closing = false;
	/** Asked for when Back would leave the app, or null when it may. */
	let onLeave: (() => void) | null = null;
	/** The one entry beneath all screens that keeps Back in the app is there. */
	let guarded = false;
	const listeners = new Set<() => void>();

	function show(next: readonly Screen[]) {
		screens = next;
		for (const listener of listeners) listener();
	}

	const push = (place: number) => history.pushState({ footReel: place }, "");
	/** The place beneath the first screen. */
	const floor = () => base + (guarded ? 1 : 0);

	function drop(entries: number) {
		if (entries === 0) return;
		own++;
		history.go(-entries);
	}

	/**
	 * Adds or takes away the guard. Only with no screen open and no move on its way, because it
	 * lies beneath the screens.
	 */
	function settle() {
		if (own > 0 || screens.length > 0 || Boolean(onLeave) === guarded) return;
		guarded = !guarded;
		if (guarded) push(base + 1);
		else drop(1);
	}

	return {
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		snapshot: () => screens,
		open(screen: Screen) {
			if (unpushed > 0) unpushed++;
			else push(floor() + screens.length + 1);
			show([...screens, screen]);
		},
		/** The screens' own back and close buttons go the same way as the phone's. */
		close() {
			if (blocked || closing || unpushed > 0 || screens.length === 0) return;
			closing = true;
			history.back();
		},
		/** The `popstate` event, with the state of the entry it led to. */
		popped(state: unknown) {
			closing = false;
			if (own > 0) {
				own--;
				if (own === 0) {
					for (; unpushed > 0; unpushed--) push(floor() + screens.length - unpushed + 1);
				}
				settle();
				return;
			}
			const place = placeOf(state);
			const top = floor() + screens.length;
			// Forward, to a screen that was closed: it stays closed.
			if (place > top) drop(place - top);
			else if (blocked) for (let next = place + 1; next <= top; next++) push(next);
			else if (onLeave && guarded && place <= base) {
				// Beneath the guard: it goes back, and what was asked to hear of it does.
				push(base + 1);
				if (screens.length > 0) show([]);
				else onLeave();
			} else {
				if (place < base) base = place;
				if (guarded && place <= base) guarded = false;
				if (place < top) show(screens.slice(0, Math.max(0, place - floor())));
				settle();
			}
		},
		/**
		 * While a handler is given, Back with no screen open calls it and stays in the app. With
		 * null, Back works as it did.
		 */
		guard(handler: (() => void) | null) {
			onLeave = handler;
			settle();
		},
		/** While an order is on its way the screen stays. */
		block(value: boolean) {
			blocked = value;
		},
		/** Puts one screen in the place of all, also while a close is on its way. */
		replace(screen: Screen) {
			if (unpushed === 0) {
				if (screens.length === 0) push(floor() + 1);
				else if (closing) {
					// The close drops one entry itself, and its arrival is then one of our own moves.
					closing = false;
					own++;
					if (screens.length === 1) unpushed = 1;
					else drop(screens.length - 2);
				} else drop(screens.length - 1);
			} else unpushed = 1;
			show([screen]);
		},
		clear() {
			let left = screens.length - unpushed;
			unpushed = 0;
			// A close on its way drops one entry itself, and its arrival is then one of our own moves.
			if (closing) {
				closing = false;
				own++;
				left--;
			}
			drop(left);
			show([]);
		},
	};
}

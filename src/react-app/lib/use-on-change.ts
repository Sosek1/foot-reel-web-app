import { useEffect, useRef } from "react";

/** Calls `then` with the old value when the value changes, and not for the one it starts with. */
export function useOnChange<T>(value: T, then: (was: T) => void) {
	const seen = useRef(value);
	useEffect(() => {
		const was = seen.current;
		if (Object.is(was, value)) return;
		seen.current = value;
		then(was);
	}, [value, then]);
}

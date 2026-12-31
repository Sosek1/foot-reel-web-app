import { useEffect, useRef } from "react";

/** Calls `then` when the value changes, and not for the one it starts with. */
export function useOnChange(value: unknown, then: () => void) {
	const seen = useRef(value);
	useEffect(() => {
		if (Object.is(seen.current, value)) return;
		seen.current = value;
		then();
	}, [value, then]);
}

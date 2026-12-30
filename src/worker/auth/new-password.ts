// What cannot work is refused before Supabase is asked.

export type NewPasswordError =
	| "invalid_input"
	| "password_too_short"
	| "password_too_long"
	| "same_password";

const MIN_CHARACTERS = 8;
/** bcrypt, which Supabase uses, reads no further. */
const MAX_BYTES = 72;

const isFilled = (value: unknown): value is string => typeof value === "string" && value !== "";

/** Nothing is trimmed: a space is part of a password. */
export function checkNewPassword(
	current: unknown,
	next: unknown,
): { current: string; next: string } | NewPasswordError {
	if (!isFilled(current) || !isFilled(next)) return "invalid_input";
	if ([...next].length < MIN_CHARACTERS) return "password_too_short";
	if (new TextEncoder().encode(next).length > MAX_BYTES) return "password_too_long";
	if (next === current) return "same_password";
	return { current, next };
}

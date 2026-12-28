import { isAuthApiError, isAuthRetryableFetchError, type AuthError } from "@supabase/supabase-js";

/**
 * True when the error says nothing about the caller: a limit, an outage, or a refusal that did not
 * come from Auth itself. Auth always names its reason in `code`; the gateway in front of it, which
 * refuses for example a revoked secret key, does not.
 */
export const isUnavailable = (error: AuthError) =>
	error.status === 429 || isAuthRetryableFetchError(error) || (isAuthApiError(error) && !error.code);

/** Never the message: it can hold an address. */
export function logUnavailable(operation: string, error?: AuthError) {
	if (error) {
		console.error(`Supabase Auth failed: ${operation}`, error.name, error.status, error.code);
	} else {
		console.error(`Supabase Auth did not answer in time: ${operation}`);
	}
}

export type Role = "footballer" | "admin";

export type User = { id: string; email: string; name: string; role: Role };

/**
 * The user behind verified claims, or null if they have no access. Role and name come only from
 * `app_metadata`, which users cannot change.
 */
export function toUser(claims: {
	sub: string;
	email?: string;
	app_metadata?: Record<string, unknown>;
}): User | null {
	const role = claims.app_metadata?.role;
	if (role !== "footballer" && role !== "admin") return null;
	const email = claims.email ?? "";
	const name = claims.app_metadata?.name;
	return {
		id: claims.sub,
		email,
		name: typeof name === "string" && name.trim() ? name : email,
		role,
	};
}

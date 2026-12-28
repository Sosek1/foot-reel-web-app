// The rules for footballers' accounts, on top of Supabase's admin functions.
import { createClient, type AuthError, type User } from "@supabase/supabase-js";
import { logUnavailable } from "../auth/errors.ts";
import { TIMED_OUT, withTimeout } from "../auth/timeout.ts";
import { generatePassword } from "./password.ts";

const TIME_LIMIT_MS = 10_000;
const PAGE_SIZE = 1000;

export type Footballer = { id: string; name: string; email: string };

export type AccountError = "invalid_input" | "email_taken" | "not_found" | "auth_unavailable";

/** Its own client with no user session, never the login client. */
const adminApi = (env: Env) =>
	createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
		auth: { persistSession: false, autoRefreshToken: false },
	}).auth.admin;

function errorOf(error: AuthError): AccountError {
	if (error.code === "email_exists") return "email_taken";
	if (error.code === "user_not_found") return "not_found";
	if (error.code === "validation_failed" || error.code === "email_address_invalid") {
		return "invalid_input";
	}
	logUnavailable("accounts", error);
	return "auth_unavailable";
}

async function limited<T>(work: Promise<T>): Promise<T | "auth_unavailable"> {
	const result = await withTimeout(work, TIME_LIMIT_MS);
	if (result !== TIMED_OUT) return result;
	logUnavailable("accounts");
	return "auth_unavailable";
}

const toFootballer = (user: User): Footballer => {
	const name: unknown = user.app_metadata.name;
	const email = user.email ?? "";
	return { id: user.id, name: typeof name === "string" && name.trim() ? name : email, email };
};

const isFootballer = (user: User) => user.app_metadata.role === "footballer";

export function listFootballers(env: Env): Promise<Footballer[] | AccountError> {
	const admin = adminApi(env);
	async function all() {
		const found: Footballer[] = [];
		// Read until an empty page: the server may give fewer per page than asked for.
		for (let page = 1; ; page++) {
			const { data, error } = await admin.listUsers({ page, perPage: PAGE_SIZE });
			if (error) return errorOf(error);
			if (data.users.length === 0) break;
			found.push(...data.users.filter(isFootballer).map(toFootballer));
		}
		return found.sort((a, b) => a.name.localeCompare(b.name, "pl"));
	}
	return limited(all());
}

export function createFootballer(
	env: Env,
	input: { name: string; email: string },
): Promise<{ footballer: Footballer; password: string } | AccountError> {
	const admin = adminApi(env);
	async function create() {
		const password = generatePassword();
		const { data, error } = await admin.createUser({
			email: input.email,
			password,
			email_confirm: true,
			// Users cannot change app_metadata, so the name lives there next to the role.
			app_metadata: { role: "footballer", name: input.name },
		});
		if (error) return errorOf(error);
		return { footballer: toFootballer(data.user), password };
	}
	return limited(create());
}

export function setFootballerPassword(
	env: Env,
	id: string,
): Promise<{ password: string } | AccountError> {
	const admin = adminApi(env);
	async function replace() {
		const found = await admin.getUserById(id);
		if (found.error) return errorOf(found.error);
		// Only footballers: this must never change an administrator's password.
		if (!isFootballer(found.data.user)) return "not_found" as const;
		const password = generatePassword();
		const { error } = await admin.updateUserById(id, { password });
		return error ? errorOf(error) : { password };
	}
	return limited(replace());
}

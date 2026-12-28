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

/** Only footballers: never an administrator or an unknown ID. */
async function findFootballer(
	admin: ReturnType<typeof adminApi>,
	id: string,
): Promise<User | AccountError> {
	const { data, error } = await admin.getUserById(id);
	if (error) return errorOf(error);
	return isFootballer(data.user) ? data.user : "not_found";
}

export function checkFootballer(env: Env, id: string): Promise<boolean | "auth_unavailable"> {
	const admin = adminApi(env);
	async function check() {
		const found = await findFootballer(admin, id);
		if (typeof found !== "string") return true;
		return found === "auth_unavailable" ? found : false;
	}
	return limited(check());
}

export function setFootballerPassword(
	env: Env,
	id: string,
): Promise<{ password: string } | AccountError> {
	const admin = adminApi(env);
	async function replace() {
		// This must never change an administrator's password.
		const found = await findFootballer(admin, id);
		if (typeof found === "string") return found;
		const password = generatePassword();
		const { error } = await admin.updateUserById(id, { password });
		return error ? errorOf(error) : { password };
	}
	return limited(replace());
}

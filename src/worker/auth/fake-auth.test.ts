import { createClient } from "@supabase/supabase-js";
import { afterEach, expect, it, vi } from "vitest";
import { createFakeAuth, FAKE_SECRET_KEY } from "../../../test/fake-auth.ts";

afterEach(() => {
	vi.unstubAllGlobals();
});

it("logs in against the fake Auth server", async () => {
	const fake = createFakeAuth();
	const user = fake.addUser({
		email: "footballer@example.com",
		password: "footballer-password",
		app_metadata: { role: "footballer", name: "Test" },
	});
	vi.stubGlobal("fetch", (input: RequestInfo, init?: RequestInit) =>
		fake.fetch(new Request(input, init)),
	);
	const client = createClient("http://fake.test", FAKE_SECRET_KEY, {
		auth: { persistSession: false, autoRefreshToken: false },
	});

	const login = await client.auth.signInWithPassword({
		email: user.email,
		password: user.password,
	});
	const claims = await client.auth.getClaims(login.data.session?.access_token);
	const refused = await client.auth.signInWithPassword({ email: user.email, password: "wrong" });

	expect(claims.data?.claims.sub).toBe(user.id);
	expect(claims.data?.claims.app_metadata?.role).toBe("footballer");
	expect(refused.error?.code).toBe("invalid_credentials");
});

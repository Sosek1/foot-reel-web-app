// Serves the fake Auth and table API on localhost, so the screens can be tried without Supabase.
// Run with `node test/fake-auth-server.ts`. See README, "Without Supabase".
import { createServer } from "node:http";
import { createFakeAuth, type Fault, type FaultTarget } from "./fake-auth.ts";
import { createFakeTables, type TableFault } from "./fake-tables.ts";

const port = Number(process.env.FAKE_AUTH_PORT ?? 54321);
const fake = createFakeAuth();
const tables = createFakeTables((id) => fake.users.has(id));

fake.addUser({
	email: "admin@example.com",
	password: "admin-password",
	app_metadata: { role: "admin", name: "Ala Admin" },
});
fake.addUser({
	email: "footballer@example.com",
	password: "footballer-password",
	app_metadata: { role: "footballer", name: "Franek Piłkarz" },
});

createServer(async (incoming, outgoing) => {
	const chunks: Buffer[] = [];
	for await (const chunk of incoming) chunks.push(chunk as Buffer);
	const body = Buffer.concat(chunks).toString();
	const url = `http://127.0.0.1:${port}${incoming.url}`;

	// Switches faults on and off, e.g. {"login": 503} or {"insert orders": 503}; {} clears them all.
	if (incoming.url === "/__fake/faults") {
		fake.faults.clear();
		tables.faults.clear();
		for (const [target, fault] of Object.entries(JSON.parse(body || "{}"))) {
			// "select", or "select orders" for one table.
			if (/^(select|insert|update|delete)( |$)/.test(target)) {
				tables.faults.set(target as "select", fault as TableFault);
			} else {
				fake.faults.set(target as FaultTarget, fault as Fault);
			}
		}
		outgoing.writeHead(204).end();
		return;
	}

	// Changes the settings and ends a user's sessions, e.g.
	// {"settings": {"secureChange": true}, "endSessions": "footballer@example.com"}.
	if (incoming.url === "/__fake/auth") {
		const { settings, endSessions } = JSON.parse(body || "{}") as {
			settings?: Partial<typeof fake.settings>;
			endSessions?: string;
		};
		Object.assign(fake.settings, settings);
		for (const user of fake.users.values()) {
			if (user.email === endSessions) fake.endSessions(user.id);
		}
		outgoing.writeHead(204).end();
		return;
	}

	try {
		const server = incoming.url?.startsWith("/rest/") ? tables : fake;
		const response = await server.fetch(
			new Request(url, {
				method: incoming.method,
				headers: incoming.headers as Record<string, string>,
				body: body || undefined,
			}),
		);
		outgoing.writeHead(response.status, Object.fromEntries(response.headers));
		outgoing.end(await response.text());
	} catch {
		incoming.socket.destroy();
	}
}).listen(port, "127.0.0.1", () => {
	console.log(`Fake Auth server on http://127.0.0.1:${port}`);
});

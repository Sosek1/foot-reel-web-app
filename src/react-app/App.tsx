import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api, type ApiResult, type User } from "@/lib/api";
import { AdminScreen } from "@/screens/AdminScreen";
import { FootballerScreen } from "@/screens/FootballerScreen";
import { LoginScreen } from "@/screens/LoginScreen";
import { Message } from "@/screens/Message";

type State =
	| { kind: "loading" }
	| { kind: "login" }
	| { kind: "user"; user: User }
	| { kind: "no_access" }
	| { kind: "unavailable" };

/** An outage is never shown as the login screen: the session may well be fine. */
function stateOf(result: ApiResult<User>): State {
	if (result.ok) return { kind: "user", user: result.data };
	if (result.status === 401) return { kind: "login" };
	if (result.status === 403) return { kind: "no_access" };
	return { kind: "unavailable" };
}

function App() {
	const [state, setState] = useState<State>({ kind: "loading" });

	const check = useCallback(() => {
		void api<User>("/api/me").then((result) => setState(stateOf(result)));
	}, []);

	useEffect(check, [check]);

	const logOut = useCallback(() => {
		void api<null>("/api/logout", undefined, "POST").then((result) =>
			setState(result.ok ? { kind: "login" } : { kind: "unavailable" }),
		);
	}, []);

	const refused = useCallback(
		(status: 401 | 403) => setState({ kind: status === 401 ? "login" : "no_access" }),
		[],
	);

	const retry = () => {
		setState({ kind: "loading" });
		check();
	};

	switch (state.kind) {
		case "loading":
			return <Message title="Foot Reel">Ładowanie…</Message>;
		case "login":
			return <LoginScreen onLogin={(user) => setState({ kind: "user", user })} />;
		case "no_access":
			return (
				<Message title="Brak dostępu">
					<p>To konto nie ma dostępu do aplikacji. Napisz do nas.</p>
					<Button className="h-11 w-full text-base" onClick={logOut}>
						Wyloguj
					</Button>
				</Message>
			);
		case "unavailable":
			return (
				<Message title="Nie udało się połączyć">
					<p>Sprawdź internet i spróbuj ponownie za chwilę.</p>
					<Button className="h-11 w-full text-base" onClick={retry}>
						Spróbuj ponownie
					</Button>
				</Message>
			);
		case "user":
			return state.user.role === "admin" ? (
				<AdminScreen user={state.user} onLogOut={logOut} onRefused={refused} />
			) : (
				<FootballerScreen user={state.user} onLogOut={logOut} onRefused={refused} />
			);
	}
}

export default App;

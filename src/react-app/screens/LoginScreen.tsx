import { useState, type FormEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, type User } from "@/lib/api";

const MESSAGES: Record<string, string> = {
	invalid_input: "Wpisz e-mail i hasło.",
	invalid_credentials: "Nieprawidłowy e-mail lub hasło.",
	too_many_attempts: "Za dużo prób logowania. Odczekaj kilka minut i spróbuj ponownie.",
	no_access: "To konto nie ma dostępu do aplikacji. Napisz do nas.",
	network: "Brak połączenia. Sprawdź internet i spróbuj ponownie.",
	auth_unavailable: "Logowanie chwilowo nie działa. Spróbuj ponownie za chwilę.",
};

export function LoginScreen({ onLogin }: { onLogin: (user: User) => void }) {
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [visible, setVisible] = useState(false);
	const [sending, setSending] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function submit(event: FormEvent) {
		event.preventDefault();
		setSending(true);
		setError(null);
		const result = await api<User>("/api/login", { email, password }, "POST");
		setSending(false);
		if (result.ok) onLogin(result.data);
		else setError(MESSAGES[result.error] ?? MESSAGES.auth_unavailable);
	}

	return (
		<main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 py-4 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]">
			<h1 className="text-center text-3xl font-semibold">Foot Reel</h1>
			<form className="flex flex-col gap-4" onSubmit={submit}>
				<div className="flex flex-col gap-2">
					<Label htmlFor="email">E-mail</Label>
					<Input
						id="email"
						type="email"
						autoComplete="username"
						autoCapitalize="none"
						required
						className="h-11 text-base md:text-base"
						value={email}
						onChange={(event) => setEmail(event.target.value)}
					/>
				</div>
				<div className="flex flex-col gap-2">
					<Label htmlFor="password">Hasło</Label>
					<div className="flex gap-2">
						<Input
							id="password"
							type={visible ? "text" : "password"}
							autoComplete="current-password"
							autoCapitalize="none"
							autoCorrect="off"
							spellCheck={false}
							required
							className="h-11 text-base md:text-base"
							value={password}
							onChange={(event) => setPassword(event.target.value)}
						/>
						<Button
							type="button"
							variant="outline"
							className="h-11 w-20 shrink-0"
							aria-pressed={visible}
							onClick={() => setVisible(!visible)}
						>
							{visible ? "Ukryj" : "Pokaż"}
						</Button>
					</div>
				</div>
				{error && (
					<Alert variant="destructive">
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				)}
				<Button type="submit" className="h-11 text-base" disabled={sending}>
					{sending ? "Logowanie…" : "Zaloguj"}
				</Button>
			</form>
			<p className="text-center text-sm text-muted-foreground">
				Nie pamiętasz hasła? Napisz do nas, ustawimy nowe.
			</p>
		</main>
	);
}

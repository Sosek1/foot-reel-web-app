import { useState, type FormEvent } from "react";
import { Clapperboard } from "lucide-react";
import { PasswordField } from "@/components/PasswordField";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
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
	const [sending, setSending] = useState(false);
	/** The code of the last failed try, as the API gave it. */
	const [error, setError] = useState<string | null>(null);
	/** Only wrong details are the fields' fault. */
	const invalid = error === "invalid_credentials" || undefined;

	async function submit(event: FormEvent) {
		event.preventDefault();
		setSending(true);
		setError(null);
		const result = await api<User>("/api/login", { email, password }, "POST");
		setSending(false);
		if (result.ok) onLogin(result.data);
		else setError(result.error);
	}

	return (
		<main className="flex min-h-dvh bg-muted pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
			{/* `m-auto` centres what fits and leaves the top reachable when it does not. */}
			<div className="m-auto flex w-full max-w-96 flex-col gap-5 px-4 py-6">
				<div className="flex items-center justify-center gap-2">
					<span className="flex size-6 items-center justify-center rounded-sm bg-primary text-primary-foreground">
						<Clapperboard aria-hidden className="size-4" />
					</span>
					<span className="text-base font-medium">Foot Reel</span>
				</div>
				<Card className="[--card-spacing:--spacing(6)]">
					<CardContent className="flex flex-col gap-5 px-5">
						<div className="flex flex-col gap-1.5 text-center">
							<h1 className="text-xl font-semibold tracking-tight">Miło Cię widzieć</h1>
							<p className="text-sm text-muted-foreground">Zaloguj się do Foot Reel</p>
						</div>
						<form onSubmit={submit}>
							<FieldGroup className="gap-4">
								<Field data-invalid={invalid}>
									<FieldLabel htmlFor="email">E-mail</FieldLabel>
									<Input
										id="email"
										type="email"
										autoComplete="username"
										autoCapitalize="none"
										required
										aria-invalid={invalid}
										className="h-12 text-base text-foreground md:text-base"
										value={email}
										onChange={(event) => setEmail(event.target.value)}
									/>
								</Field>
								<PasswordField
									label="Hasło"
									eyeLabel="Pokaż hasło"
									autoComplete="current-password"
									value={password}
									onChange={setPassword}
									invalid={invalid}
									required
								/>
								{error && <FieldError>{MESSAGES[error] ?? MESSAGES.auth_unavailable}</FieldError>}
								<Button type="submit" className="h-12" disabled={sending}>
									{sending ? "Logowanie…" : "Zaloguj się"}
								</Button>
							</FieldGroup>
						</form>
						<p className="text-center text-sm text-balance text-muted-foreground">
							Nie pamiętasz hasła? Napisz do nas, ustawimy nowe.
						</p>
					</CardContent>
				</Card>
			</div>
		</main>
	);
}

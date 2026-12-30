import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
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
	const [visible, setVisible] = useState(false);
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
		<main className="mx-auto flex min-h-dvh w-full max-w-[432px] flex-col justify-center gap-8 py-4 pr-[max(1.5rem,env(safe-area-inset-right))] pl-[max(1.5rem,env(safe-area-inset-left))]">
			<h1 className="text-center text-3xl font-semibold tracking-tight">Foot Reel</h1>
			<Card className="[--card-spacing:--spacing(6)]">
				<CardContent>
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
							<Field data-invalid={invalid}>
								<FieldLabel htmlFor="password">Hasło</FieldLabel>
								{/* Edge adds an eye of its own; ours is enough. */}
								<div className="relative">
									<Input
										id="password"
										type={visible ? "text" : "password"}
										autoComplete="current-password"
										autoCapitalize="none"
										autoCorrect="off"
										spellCheck={false}
										required
										aria-invalid={invalid}
										className="h-12 pr-12 text-base text-foreground md:text-base [&::-ms-reveal]:hidden"
										value={password}
										onChange={(event) => setPassword(event.target.value)}
									/>
									<Button
										type="button"
										variant="ghost"
										className="absolute top-0.5 right-0.5 size-11 text-muted-foreground"
										aria-label="Pokaż hasło"
										aria-pressed={visible}
										onClick={() => setVisible(!visible)}
									>
										{visible ? (
											<EyeOff aria-hidden className="size-5" />
										) : (
											<Eye aria-hidden className="size-5" />
										)}
									</Button>
								</div>
							</Field>
							{error && <FieldError>{MESSAGES[error] ?? MESSAGES.auth_unavailable}</FieldError>}
							<Button type="submit" className="h-12" disabled={sending}>
								{sending ? "Logowanie…" : "Zaloguj się"}
							</Button>
						</FieldGroup>
					</form>
				</CardContent>
			</Card>
			<p className="text-center text-sm text-balance text-muted-foreground">
				Nie pamiętasz hasła? Napisz do nas, ustawimy nowe.
			</p>
		</main>
	);
}

// What a footballer is told about a new password: before it is sent, and from the server's answer.

export type PasswordField = "current" | "new" | "repeat";

/** One message for each field that is wrong. */
export type FieldMessages = Partial<Record<PasswordField, string>>;

const SHORT = "Hasło musi mieć co najmniej 8 znaków.";
const LONG = "Hasło jest za długie.";
const SAME = "Nowe hasło musi być inne niż obecne.";
const UNKNOWN =
	"Nie wiemy, czy hasło się zmieniło. Sprawdź internet i naciśnij „Zapisz” jeszcze raz.";

/** The limits of `checkNewPassword` in the Worker, which has the last word. */
function newPasswordMessage(current: string, next: string) {
	if ([...next].length < 8) return SHORT;
	if (new TextEncoder().encode(next).length > 72) return LONG;
	if (next === current) return SAME;
	return undefined;
}

export function checkPasswords(current: string, next: string, repeat: string): FieldMessages {
	const found: FieldMessages = {};
	if (!current) found.current = "Wpisz obecne hasło.";
	const wrong = newPasswordMessage(current, next);
	if (wrong) found.new = wrong;
	else if (repeat !== next) found.repeat = "Hasła się różnią.";
	return found;
}

/** The server's codes that are about one field. */
const OF_FIELD: Record<string, { field: PasswordField; message: string }> = {
	wrong_password: { field: "current", message: "Obecne hasło jest nieprawidłowe." },
	weak_password: {
		field: "new",
		message:
			"To hasło jest za słabe. Wpisz dłuższe, z małą i wielką literą, cyfrą i znakiem, na przykład !.",
	},
	password_too_short: { field: "new", message: SHORT },
	password_too_long: { field: "new", message: LONG },
	same_password: { field: "new", message: SAME },
};

export function passwordProblem(
	status: number,
	code: string,
): { field: PasswordField | "form"; message: string } {
	const ofField = OF_FIELD[code];
	if (ofField) return ofField;
	const form = (message: string) => ({ field: "form" as const, message });
	if (code === "too_many_attempts") {
		return form("Za dużo prób. Odczekaj kilka minut i spróbuj ponownie.");
	}
	// `api()` calls every answer it cannot read "auth_unavailable", so the status decides too: only
	// the Worker's own 503 says for sure that nothing was changed.
	const unknown =
		code === "network" ||
		code === "unclear" ||
		(status >= 500 && !(status === 503 && code === "auth_unavailable"));
	return form(unknown ? UNKNOWN : "Nie udało się. Spróbuj ponownie za chwilę.");
}

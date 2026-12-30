import { describe, expect, it } from "vitest";
import { checkPasswords, passwordProblem } from "./new-password.ts";

const EMPTY = "Wpisz obecne hasło.";
const SHORT = "Hasło musi mieć co najmniej 8 znaków.";
const LONG = "Hasło jest za długie.";
const SAME = "Nowe hasło musi być inne niż obecne.";
const DIFFERENT = "Hasła się różnią.";
const WRONG = "Obecne hasło jest nieprawidłowe.";
const WEAK =
	"To hasło jest za słabe. Wpisz dłuższe, z małą i wielką literą, cyfrą i znakiem, na przykład !.";
const TOO_MANY = "Za dużo prób. Odczekaj kilka minut i spróbuj ponownie.";
const UNKNOWN =
	"Nie wiemy, czy hasło się zmieniło. Sprawdź internet i naciśnij „Zapisz” jeszcze raz.";
const FAILED = "Nie udało się. Spróbuj ponownie za chwilę.";

describe("checkPasswords", () => {
	const check = (next: string, repeat = next, current = "obecne-haslo") =>
		checkPasswords(current, next, repeat);

	it("finds nothing wrong with good passwords", () => {
		expect(check("zupełnie-nowe")).toEqual({});
	});

	it("names every wrong field at once", () => {
		expect(checkPasswords("", "", "x")).toEqual({ current: EMPTY, new: SHORT });
	});

	it.each([
		["ąęółśż1", SHORT],
		["ąęółśż12", undefined],
		["ą".repeat(36), undefined],
		[`${"ą".repeat(36)}a`, LONG],
		["obecne-haslo", SAME],
	])("says of the new password %s: %s", (next, message) => {
		expect(check(next).new).toBe(message);
	});

	it("asks for the repeat to match only when the new password is fine", () => {
		expect(check("nowe-haslo-1", "nowe-haslo-2")).toEqual({ repeat: DIFFERENT });
		expect(check("krótkie", "inne")).toEqual({ new: SHORT });
	});

	it("trims nothing", () => {
		expect(check("12345678 ", "12345678")).toEqual({ repeat: DIFFERENT });
	});
});

describe("passwordProblem", () => {
	it.each([
		[422, "wrong_password", "current", WRONG],
		[422, "weak_password", "new", WEAK],
		[422, "password_too_short", "new", SHORT],
		[422, "password_too_long", "new", LONG],
		[422, "same_password", "new", SAME],
		[429, "too_many_attempts", "form", TOO_MANY],
		[0, "network", "form", UNKNOWN],
		[503, "unclear", "form", UNKNOWN],
		[500, "auth_unavailable", "form", UNKNOWN],
		[502, "auth_unavailable", "form", UNKNOWN],
		[504, "auth_unavailable", "form", UNKNOWN],
		[503, "auth_unavailable", "form", FAILED],
		[400, "invalid_input", "form", FAILED],
		[404, "auth_unavailable", "form", FAILED],
		[200, "auth_unavailable", "form", FAILED],
	])("puts %i %s on the %s", (status, code, field, message) => {
		expect(passwordProblem(status, code)).toEqual({ field, message });
	});
});

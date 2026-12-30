// The footballer changes their own password, after giving the current one.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronLeft, LoaderCircle } from "lucide-react";
import { PasswordField } from "@/components/PasswordField";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { api } from "@/lib/api";
import {
	checkPasswords,
	passwordProblem,
	type FieldMessages,
	type PasswordField as FieldName,
} from "@/lib/new-password";
import { useVisibleArea } from "@/lib/use-visible-area";

const ORDER: FieldName[] = ["current", "new", "repeat"];

export function ChangePassword({
	email,
	onSending,
	onChanged,
	onRefused,
	onBack,
}: {
	email: string;
	/** While the change is on its way the screen must stay. */
	onSending: (sending: boolean) => void;
	onChanged: () => void;
	onRefused: (status: 401 | 403) => void;
	onBack: () => void;
}) {
	const area = useVisibleArea();
	const [values, setValues] = useState({ current: "", new: "", repeat: "" });
	const [messages, setMessages] = useState<FieldMessages>({});
	/** A failure that is no field's fault. */
	const [problem, setProblem] = useState<string | null>(null);
	const [sending, setSending] = useState(false);
	/** A new object each time, so that the same field can get the focus again. */
	const [wrong, setWrong] = useState<{ field: FieldName } | null>(null);
	const currentInput = useRef<HTMLInputElement>(null);
	const newInput = useRef<HTMLInputElement>(null);
	const repeatInput = useRef<HTMLInputElement>(null);
	const alert = useRef<HTMLDivElement>(null);
	const saveButton = useRef<HTMLButtonElement>(null);

	// After the render, which switches the fields back on.
	useEffect(() => {
		if (!wrong) return;
		const input = { current: currentInput, new: newInput, repeat: repeatInput }[wrong.field];
		input.current?.focus();
	}, [wrong]);

	// Sending switched the button off, which took its focus. With the keyboard open the message may
	// be out of sight.
	useEffect(() => {
		if (!problem) return;
		saveButton.current?.focus();
		alert.current?.scrollIntoView({ block: "nearest" });
	}, [problem]);

	function type(field: FieldName, value: string) {
		setValues((old) => ({ ...old, [field]: value }));
		setMessages((old) => ({
			...old,
			[field]: undefined,
			...(field === "new" && { repeat: undefined }),
		}));
	}

	function show(found: FieldMessages) {
		setMessages(found);
		const first = ORDER.find((field) => found[field]);
		if (first) setWrong({ field: first });
	}

	async function submit(event: FormEvent) {
		event.preventDefault();
		if (sending) return;
		setProblem(null);
		const found = checkPasswords(values.current, values.new, values.repeat);
		if (ORDER.some((field) => found[field])) return show(found);
		setMessages({});
		setSending(true);
		onSending(true);
		const result = await api(
			"/api/password",
			{ currentPassword: values.current, newPassword: values.new },
			"POST",
		);
		onSending(false);
		if (result.ok) return onChanged();
		if (result.status === 401 || result.status === 403) return onRefused(result.status);
		setSending(false);
		const { field, message } = passwordProblem(result.status, result.error);
		if (field === "form") setProblem(message);
		else show({ [field]: message });
	}

	return (
		<div className="relative flex h-full flex-col" style={area}>
			<div className="grid grid-cols-[48px_minmax(0,1fr)_48px] items-center px-1 pt-[max(4px,env(safe-area-inset-top))] pb-1">
				<button
					type="button"
					aria-label="Wróć do profilu"
					disabled={sending}
					onClick={onBack}
					className="flex size-12 items-center justify-center disabled:opacity-40"
				>
					<ChevronLeft aria-hidden className="size-7" />
				</button>
				<h1 className="text-center text-base font-semibold">Zmień hasło</h1>
			</div>

			<form
				noValidate
				onSubmit={(event) => void submit(event)}
				className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(24px,env(safe-area-inset-bottom))]"
			>
				{/* Tells the phone's password manager whose password this is. */}
				<input type="text" autoComplete="username" value={email} readOnly hidden />
				<div className="flex flex-col gap-2">
					<PasswordField
						ref={currentInput}
						label="Obecne hasło"
						eyeLabel="Pokaż obecne hasło"
						autoComplete="current-password"
						value={values.current}
						onChange={(value) => type("current", value)}
						error={messages.current}
						disabled={sending}
					/>
					<p className="text-sm text-pretty text-muted-foreground">
						Nie pamiętasz hasła? Napisz do nas, ustawimy nowe.
					</p>
				</div>
				<PasswordField
					ref={newInput}
					label="Nowe hasło"
					eyeLabel="Pokaż nowe hasło"
					autoComplete="new-password"
					value={values.new}
					onChange={(value) => type("new", value)}
					error={messages.new}
					disabled={sending}
				/>
				<PasswordField
					ref={repeatInput}
					label="Powtórz nowe hasło"
					eyeLabel="Pokaż powtórzone hasło"
					autoComplete="new-password"
					value={values.repeat}
					onChange={(value) => type("repeat", value)}
					error={messages.repeat}
					disabled={sending}
				/>
				{problem && <FieldError ref={alert}>{problem}</FieldError>}
				<Button ref={saveButton} type="submit" className="h-12 shrink-0" disabled={sending}>
					{sending && <LoaderCircle aria-hidden className="animate-spin" />}
					{sending ? "Zapisywanie…" : "Zapisz"}
				</Button>
			</form>
		</div>
	);
}

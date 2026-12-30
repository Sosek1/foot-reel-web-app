// A password with an eye that shows what was typed.
import { useId, useState, type Ref } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function PasswordField({
	label,
	eyeLabel,
	autoComplete,
	value,
	onChange,
	error,
	invalid = Boolean(error),
	required,
	disabled,
	ref,
}: {
	label: string;
	eyeLabel: string;
	autoComplete: "current-password" | "new-password";
	value: string;
	onChange: (value: string) => void;
	/** Shown under the field. */
	error?: string;
	/** For a field that is wrong with its message elsewhere. */
	invalid?: boolean;
	required?: boolean;
	disabled?: boolean;
	ref?: Ref<HTMLInputElement>;
}) {
	const id = useId();
	const errorId = useId();
	const [visible, setVisible] = useState(false);

	return (
		<Field data-invalid={invalid || undefined}>
			<FieldLabel htmlFor={id}>{label}</FieldLabel>
			{/* Edge adds an eye of its own; ours is enough. */}
			<div className="relative">
				<Input
					ref={ref}
					id={id}
					type={visible ? "text" : "password"}
					autoComplete={autoComplete}
					autoCapitalize="none"
					autoCorrect="off"
					spellCheck={false}
					required={required}
					disabled={disabled}
					aria-invalid={invalid || undefined}
					aria-describedby={error ? errorId : undefined}
					className="h-12 pr-12 text-base text-foreground md:text-base [&::-ms-reveal]:hidden"
					value={value}
					onChange={(event) => onChange(event.target.value)}
				/>
				<Button
					type="button"
					variant="ghost"
					className="absolute top-0.5 right-0.5 size-11 text-muted-foreground"
					aria-label={eyeLabel}
					aria-pressed={visible}
					disabled={disabled}
					onClick={() => setVisible(!visible)}
				>
					{visible ? (
						<EyeOff aria-hidden className="size-5" />
					) : (
						<Eye aria-hidden className="size-5" />
					)}
				</Button>
			</div>
			{error && <FieldError id={errorId}>{error}</FieldError>}
		</Field>
	);
}

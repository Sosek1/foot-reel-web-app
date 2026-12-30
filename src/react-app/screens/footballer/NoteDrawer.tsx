// The note on one clip, written in a sheet over it.
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { SaveNote } from "@/lib/clip-notes";
import { useVisibleArea } from "@/lib/use-visible-area";

const MAX_NOTE = 300;

export function NoteDrawer({
	note,
	inReel,
	save,
	opener,
	refresh,
	onClose,
}: {
	/** The note as the server has it, empty when there is none. */
	note: string;
	inReel: boolean;
	/** Closes the drawer itself when the save succeeds. */
	save: (text: string) => Promise<SaveNote>;
	/** The button that opened the drawer, which gets the focus back. */
	opener: HTMLElement;
	/** Fetches the list again. */
	refresh: () => void;
	onClose: () => void;
}) {
	const area = useVisibleArea();
	const title = useId();
	const sheet = useRef<HTMLDivElement>(null);
	const field = useRef<HTMLTextAreaElement>(null);
	const alert = useRef<HTMLParagraphElement>(null);
	const [text, setText] = useState(note);
	const [state, setState] = useState<"writing" | "saving" | Exclude<SaveNote, "saved">>("writing");
	/** A save got no clear answer: the server may have the text, so the phone's note proves nothing. */
	const unsure = useRef(false);
	/** A save did not succeed, so the list may say something else than the screen. */
	const doubtful = useRef(false);
	const saving = state === "saving";
	const gone = state === "gone";

	useEffect(() => {
		field.current?.focus({ preventScroll: true });
		const element = sheet.current;
		return () => {
			if (doubtful.current) refresh();
			// Later, when what lay beneath can take the focus again.
			setTimeout(() => {
				if (!element?.isConnected) opener.focus({ preventScroll: true });
			});
		};
	}, [opener, refresh]);

	useEffect(() => {
		const key = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		window.addEventListener("keydown", key);
		return () => window.removeEventListener("keydown", key);
	}, [onClose]);

	// Above a keyboard the message may lie below what is in view.
	useEffect(() => {
		// Not returned: some browsers answer with a promise, which is no cleanup.
		alert.current?.scrollIntoView({ block: "nearest" });
	}, [state]);

	async function submit() {
		if (!unsure.current && text.trim() === note) {
			onClose();
			return;
		}
		setState("saving");
		const outcome = await save(text);
		if (outcome === "saved") {
			doubtful.current = false;
			return;
		}
		doubtful.current = true;
		if (outcome !== "gone") unsure.current = true;
		setState(outcome);
	}

	return (
		<div className="relative flex h-full flex-col justify-end" style={area}>
			<div aria-hidden className="absolute inset-0 bg-black/50 supports-[backdrop-filter]:bg-black/10 supports-[backdrop-filter]:backdrop-blur-[4px]" onClick={onClose} />
			<div
				ref={sheet}
				role="dialog"
				aria-modal="true"
				aria-labelledby={title}
				className="relative flex max-h-full min-h-0 flex-col rounded-t-2xl bg-card pb-[max(16px,env(safe-area-inset-bottom))] text-card-foreground shadow-[0_0_0_1px_var(--border)]"
			>
				<div className="flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain p-4">
					<div className="flex flex-col gap-1">
						<h2 id={title} className="text-base font-semibold">
							Uwagi do montażu
						</h2>
						<p className="text-sm text-pretty text-muted-foreground">
							Pomogą lepiej pokazać tę akcję w rolce.
						</p>
						{inReel && (
							<p className="text-sm text-pretty text-muted-foreground">
								Ten klip jest już w rolce. Zespół zobaczy zmianę, ale mógł go już zmontować.
							</p>
						)}
					</div>
					<Textarea
						ref={field}
						aria-labelledby={title}
						placeholder="Na przykład: zwolnij przed strzałem"
						rows={4}
						maxLength={MAX_NOTE}
						value={text}
						disabled={saving || gone}
						onChange={(event) => setText(event.target.value)}
						// Where the browser can, the field starts low and grows with its text.
						className="min-h-26 shrink-0 supports-[field-sizing:content]:field-sizing-content supports-[field-sizing:content]:max-h-26 supports-[field-sizing:content]:min-h-16"
					/>
					{state !== "writing" && !saving && (
						<p ref={alert} role="alert" className="text-sm text-pretty">
							{gone ? (
								<span className="font-medium text-destructive">Tego klipu już nie ma.</span>
							) : (
								<>
									<span className="font-medium text-destructive">
										{state === "offline" ? "Brak internetu." : "Nie udało się zapisać."}
									</span>{" "}
									Tekst nadal tu jest.
								</>
							)}
						</p>
					)}
				</div>
				<div className="px-4">
					<Button
						className="h-12 w-full"
						disabled={saving}
						onClick={gone ? onClose : () => void submit()}
					>
						{saving
							? "Zapisywanie…"
							: gone
								? "Zamknij"
								: state === "writing"
									? "Zapisz"
									: "Spróbuj ponownie"}
					</Button>
				</div>
			</div>
		</div>
	);
}

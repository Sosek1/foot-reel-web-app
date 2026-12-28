import type { ReactNode } from "react";

/** A short notice in the middle of the screen. */
export function Message({ title, children }: { title: string; children: ReactNode }) {
	return (
		<main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col items-center justify-center gap-4 py-4 text-center pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]">
			<h1 className="text-2xl font-semibold">{title}</h1>
			{children}
		</main>
	);
}

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { User } from "@/lib/api";

export type ScreenProps = { user: User; onLogOut: () => void };

/** The header every logged-in screen shares. */
export function Layout({ user, onLogOut, children }: ScreenProps & { children: ReactNode }) {
	return (
		<div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-6 py-4 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]">
			<header className="flex items-center justify-between gap-3 border-b pb-3">
				<p className="min-w-0 truncate font-medium">{user.name}</p>
				<Button variant="outline" className="h-11 shrink-0" onClick={onLogOut}>
					Wyloguj
				</Button>
			</header>
			<main className="flex flex-col gap-4">{children}</main>
		</div>
	);
}

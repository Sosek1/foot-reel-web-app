import { Button } from "@/components/ui/button";
import { initials } from "@/lib/initials";
import type { ScreenProps } from "../types";

export function AdminProfile({
	user,
	onLogOut,
	busy,
}: ScreenProps & {
	/** Files are being sent or taken back, which lasts seconds. */
	busy: boolean;
}) {
	return (
		<>
			<h1 className="sr-only md:hidden">Profil</h1>
			<div className="flex items-center gap-4 py-2">
				<span
					aria-hidden
					className="flex size-[72px] shrink-0 items-center justify-center rounded-full bg-secondary text-2xl font-medium"
				>
					{initials(user.name)}
				</span>
				<div className="min-w-0">
					<p className="text-lg font-semibold tracking-tight break-words">{user.name}</p>
					<p className="text-sm break-all text-muted-foreground">{user.email}</p>
					<p className="text-sm text-muted-foreground">Administrator</p>
				</div>
			</div>
			<div className="border-t pt-2">
				<Button
					variant="ghost"
					className="h-14 w-full justify-start px-0 text-destructive"
					disabled={busy}
					onClick={onLogOut}
				>
					Wyloguj
				</Button>
			</div>
		</>
	);
}

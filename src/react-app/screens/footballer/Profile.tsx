// The "Profil" tab: who is logged in, three numbers that open what they count, and logging out.
import { Button } from "@/components/ui/button";
import type { User } from "@/lib/api";
import { initials } from "@/lib/initials";

/** A number that opens what it counts. Null is a number that is not known, which is not zero. */
function Count({
	label,
	value,
	onOpen,
}: {
	label: string;
	value: number | null;
	onOpen: () => void;
}) {
	return (
		<button
			type="button"
			aria-label={`${label}: ${value ?? "brak danych"}`}
			onClick={onOpen}
			className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center rounded-lg"
		>
			<span className="text-base font-semibold tabular-nums">{value ?? "–"}</span>
			<span className="text-xs text-muted-foreground">{label}</span>
		</button>
	);
}

export function Profile({
	user,
	clips,
	saved,
	sent,
	onClips,
	onSaved,
	onSent,
	onLogOut,
}: {
	user: User;
	/** The footballer's clips, the saved ones among them, and the reels sent. */
	clips: number | null;
	saved: number | null;
	sent: number | null;
	onClips: () => void;
	onSaved: () => void;
	onSent: () => void;
	onLogOut: () => void;
}) {
	return (
		<>
			<div className="flex items-center gap-4 px-4 pt-5 pb-6">
				<span
					aria-hidden
					className="flex size-[72px] shrink-0 items-center justify-center rounded-full bg-secondary text-2xl font-medium"
				>
					{initials(user.name)}
				</span>
				<div className="min-w-0">
					<h1 className="text-lg font-semibold tracking-tight break-words">{user.name}</h1>
					<p className="text-sm break-all text-muted-foreground">{user.email}</p>
				</div>
			</div>
			<div className="flex px-2 pb-4">
				<Count label="Klipy" value={clips} onOpen={onClips} />
				<Count label="Zapisane" value={saved} onOpen={onSaved} />
				<Count label="Wysłane" value={sent} onOpen={onSent} />
			</div>
			<div className="border-t pt-1">
				<Button
					variant="ghost"
					className="h-14 w-full justify-start rounded-none px-4 text-destructive"
					onClick={onLogOut}
				>
					Wyloguj się
				</Button>
			</div>
		</>
	);
}

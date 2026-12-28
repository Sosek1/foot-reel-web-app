import { useCallback, useLayoutEffect, useState } from "react";
import { SquarePlay } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Watch } from "./footballer/Watch";
import type { ScreenProps } from "./Layout";

/** The footballer's own frame: dark, full screen, with the menu floating over its foot. */
export function FootballerScreen({
	user,
	onLogOut,
	onRefused,
}: ScreenProps & { onRefused: (status: 401 | 403) => void }) {
	const [tab, setTab] = useState<"watch" | "profile">("watch");
	const showClips = useCallback(() => setTab("watch"), []);

	// On <html>, so no white shows at the edges. The page itself never scrolls or reloads by a pull.
	useLayoutEffect(() => {
		const root = document.documentElement;
		root.classList.add("dark");
		root.style.colorScheme = "dark";
		root.style.overscrollBehavior = "none";
		return () => {
			root.classList.remove("dark");
			root.style.colorScheme = "";
			root.style.overscrollBehavior = "";
		};
	}, []);

	const initials = user.name
		.split(/\s+/)
		.map((part) => part[0])
		.slice(0, 2)
		.join("")
		.toUpperCase();

	const tabClass = (own: typeof tab) =>
		`flex flex-1 items-center justify-center rounded-full ${tab === own ? "text-foreground" : "text-muted-foreground"}`;

	return (
		<div className="fixed inset-x-0 top-0 mx-auto h-dvh w-full max-w-[430px] overflow-hidden bg-background text-foreground [--above-menu:calc(max(12px,env(safe-area-inset-bottom))+72px)]">
			<main className="h-full" inert={tab !== "watch"}>
				<h2 className="sr-only">Twoje klipy</h2>
				<Watch
					userId={user.id}
					covered={tab !== "watch"}
					onWelcome={showClips}
					onRefused={onRefused}
				/>
			</main>

			{tab === "profile" && (
				<section
					aria-label="Profil"
					className="absolute inset-0 flex flex-col gap-4 overflow-y-auto bg-background px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-(--above-menu)"
				>
					<h1 className="text-xl font-semibold tracking-tight">Profil</h1>
					<div className="min-w-0">
						<p className="font-medium break-words">{user.name}</p>
						<p className="text-sm break-all text-muted-foreground">{user.email}</p>
					</div>
					<div className="border-t pt-2">
						<Button
							variant="ghost"
							className="h-14 w-full justify-start px-0 text-destructive"
							onClick={onLogOut}
						>
							Wyloguj
						</Button>
					</div>
				</section>
			)}

			<nav
				aria-label="Menu główne"
				className="absolute inset-x-5 bottom-[max(12px,env(safe-area-inset-bottom))] flex h-14 rounded-full bg-card/82 px-2 shadow-[inset_0_0_0_1px_var(--border),0_6px_24px_rgba(0,0,0,.35)] backdrop-blur-xl backdrop-saturate-150"
			>
				<button
					type="button"
					aria-label="Oglądaj"
					aria-current={tab === "watch" ? "page" : undefined}
					onClick={showClips}
					className={tabClass("watch")}
				>
					<SquarePlay aria-hidden className="size-[26px]" />
				</button>
				<button
					type="button"
					aria-label="Profil"
					aria-current={tab === "profile" ? "page" : undefined}
					onClick={() => setTab("profile")}
					className={tabClass("profile")}
				>
					<span
						aria-hidden
						className="flex size-[30px] items-center justify-center rounded-full border-[1.75px] border-current text-xs font-semibold"
					>
						{initials}
					</span>
				</button>
			</nav>
		</div>
	);
}

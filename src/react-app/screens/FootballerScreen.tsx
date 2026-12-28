import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useState,
	useSyncExternalStore,
} from "react";
import { SquarePlay } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { createMarks, type MarkStorage } from "@/lib/marks";
import type { WatchableClip } from "@/lib/watching";
import { Watch } from "./footballer/Watch";
import type { ScreenProps } from "./Layout";

/** How often taps that did not go through are tried again while the page is visible. */
const RETRY_MS = 30_000;

function storageOrNull(): MarkStorage | null {
	try {
		return localStorage;
	} catch {
		return null;
	}
}

/** The saved clips of one account: shown at once, sent one by one, tried again until they arrive. */
function useMarks(userId: string, onRefused: (status: 401 | 403) => void) {
	const [marks] = useState(() =>
		createMarks({
			account: userId,
			storage: storageOrNull(),
			send: (clipId, saved) =>
				api(`/api/clips/${clipId}/mark`, undefined, saved ? "PUT" : "DELETE", { keepalive: true }),
			onRefused,
		}),
	);

	useEffect(() => {
		const retry = () => {
			if (document.visibilityState === "visible") marks.resume();
		};
		marks.start();
		window.addEventListener("online", retry);
		document.addEventListener("visibilitychange", retry);
		const timer = setInterval(retry, RETRY_MS);
		return () => {
			marks.stop();
			window.removeEventListener("online", retry);
			document.removeEventListener("visibilitychange", retry);
			clearInterval(timer);
		};
	}, [marks]);

	return { marks, ...useSyncExternalStore(marks.subscribe, marks.snapshot) };
}

/** The footballer's own frame: dark, full screen, with the menu floating over its foot. */
export function FootballerScreen({
	user,
	onLogOut,
	onRefused,
}: ScreenProps & { onRefused: (status: 401 | 403) => void }) {
	const [tab, setTab] = useState<"watch" | "profile">("watch");
	const showClips = useCallback(() => setTab("watch"), []);
	const { marks, saved, trouble } = useMarks(user.id, onRefused);
	/** The newest list the server gave. */
	const [latest, setLatest] = useState<WatchableClip[]>([]);
	const inReel = useMemo(
		() => new Set(latest.filter((clip) => clip.inReel).map((clip) => clip.id)),
		[latest],
	);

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
					marks={marks}
					saved={saved}
					inReel={inReel}
					trouble={trouble}
					onList={setLatest}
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

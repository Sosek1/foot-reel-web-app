// The footballer's menu, floating over the foot of the tabs and of some of the screens above them.
import { useState } from "react";
import { Clapperboard, Grid3x3 } from "lucide-react";
import { initials } from "@/lib/initials";
import { useVisibleArea } from "@/lib/use-visible-area";

export type Tab = "watch" | "library" | "reels" | "profile";

/** A keyboard takes more of the screen than a browser's bars do. */
const KEYBOARD_PX = 120;

export function Menu({
	marked,
	name,
	waiting,
	disabled,
	underKeyboard,
	onTab,
}: {
	marked: Tab;
	/** Whose initials stand for the profile. */
	name: string;
	/** Saved clips wait to be sent. */
	waiting: boolean;
	disabled: boolean;
	/** Hidden while the phone's keyboard is open, so as not to cover a form. */
	underKeyboard: boolean;
	onTab: (tab: Tab) => void;
}) {
	const area = useVisibleArea();
	const [nav, setNav] = useState<HTMLElement | null>(null);
	// Against the app's frame: whether the keyboard changes the window's own height differs by browser.
	const frame = nav?.parentElement?.clientHeight;
	const covered =
		underKeyboard && area !== undefined && frame !== undefined && frame - area.height > KEYBOARD_PX;

	const button = (tab: Tab, label: string) => ({
		type: "button" as const,
		"aria-label": label,
		"aria-current": marked === tab ? ("page" as const) : undefined,
		disabled,
		onClick: () => onTab(tab),
		className: `flex flex-1 items-center justify-center rounded-full ${marked === tab ? "text-foreground" : "text-muted-foreground"}`,
	});

	return (
		<nav
			ref={setNav}
			aria-label="Menu główne"
			className={`absolute inset-x-5 bottom-[max(12px,env(safe-area-inset-bottom))] h-14 rounded-full bg-card/82 px-2 shadow-[inset_0_0_0_1px_var(--border),0_6px_24px_rgba(0,0,0,.35)] backdrop-blur-xl backdrop-saturate-150 ${covered ? "hidden" : "flex"}`}
		>
			<button {...button("watch", "Oglądaj")}>
				<svg
					aria-hidden
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.75"
					strokeLinecap="round"
					strokeLinejoin="round"
					className="size-[26px]"
				>
					<rect x="3" y="3" width="18" height="18" rx="5" />
					<path d="M10 8.6v6.8l5.4-3.4Z" fill="currentColor" />
				</svg>
			</button>
			<button {...button("library", "Klipy")}>
				<Grid3x3 aria-hidden strokeWidth={1.75} className="size-[26px]" />
			</button>
			<button {...button("reels", "Rolki")}>
				<span className="relative flex">
					<Clapperboard aria-hidden strokeWidth={1.75} className="size-[26px]" />
					{waiting && (
						<span
							aria-hidden
							data-testid="reels-dot"
							className="absolute -top-0.5 -right-1 size-2 rounded-full bg-saved"
						/>
					)}
				</span>
			</button>
			<button {...button("profile", "Profil")}>
				<span
					aria-hidden
					className={`flex size-[26px] items-center justify-center rounded-full bg-secondary text-[10px] font-semibold text-foreground ${marked === "profile" ? "ring-[1.5px] ring-foreground" : ""}`}
				>
					{initials(name)}
				</span>
			</button>
		</nav>
	);
}

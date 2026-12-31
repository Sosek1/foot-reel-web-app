import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Upload, Users } from "lucide-react";
import type { ListedFootballer, User } from "@/lib/api";
import { initials } from "@/lib/initials";
import { useStillPage } from "@/lib/still-page";
import { AdminColumn } from "./AdminColumn";
import { AdminTopBar, type Crumb } from "./AdminTopBar";

export type AdminTab = "footballers" | "send" | "profile";

/** A screen over the tab, under its own key. A wide one uses all of a wide screen. */
export type Layer = { key: string; node: ReactNode; wide?: boolean };

/** From this width the column is shown unless it was hidden. */
const ROOMY = "(min-width: 1024px)";

function useRoomy() {
	return useSyncExternalStore(
		(changed) => {
			const media = window.matchMedia(ROOMY);
			media.addEventListener("change", changed);
			return () => media.removeEventListener("change", changed);
		},
		() => window.matchMedia(ROOMY).matches,
	);
}

/**
 * The administrator's frame: dark, full height, with the content scrolling inside it. On a phone
 * the menu floats over the foot, on a wide screen there is a column on the left and a bar on top.
 */
export function AdminFrame({
	tab,
	onTab,
	user,
	waiting,
	footballers,
	openId,
	onFootballer,
	path,
	action,
	view,
	wide,
	over,
	cover,
	children,
}: {
	tab: AdminTab;
	onTab: (tab: AdminTab) => void;
	user: User;
	/** Some footballer waits for a reel. */
	waiting: boolean;
	footballers: ListedFootballer[];
	/** Whose page is open. */
	openId: string | null;
	onFootballer: (footballer: ListedFootballer) => void;
	path: Crumb[];
	/** The bar's one action. */
	action: ReactNode;
	/** Changes with the screen shown, so that the next one starts at its top. */
	view: string;
	/** The tab uses all of a wide screen. */
	wide: boolean;
	/**
	 * Screens over the tab, the top one last, with the menu still in reach. The tab and the screens
	 * beneath the top one stay as they were.
	 */
	over: Layer[];
	/** A screen over everything, the menu too. */
	cover?: ReactNode;
	children: ReactNode;
}) {
	useStillPage();
	const roomy = useRoomy();
	/** Once the button is used, the choice holds. */
	const [chosen, setChosen] = useState<boolean | null>(null);
	const columnShown = chosen ?? roomy;

	// Room for the menu, which floats over the foot of a phone's screen.
	const scrolls = "overflow-y-auto pb-[calc(max(12px,env(safe-area-inset-bottom))+72px)] md:pb-4";
	const column = (wide: boolean) =>
		`mx-auto flex min-h-full w-full max-w-[720px] flex-col gap-4 pt-[max(1rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] ${wide ? "md:max-w-none md:pt-6 md:pr-6 md:pl-6" : "md:pr-4 md:pl-4"}`;

	const item = (own: AdminTab, label: string, icon: ReactNode) => (
		<button
			type="button"
			aria-label={own === "footballers" && waiting ? `${label}, ktoś czeka na rolkę` : label}
			aria-current={tab === own ? "page" : undefined}
			onClick={() => onTab(own)}
			className={`flex flex-1 items-center justify-center rounded-full ${tab === own ? "text-foreground" : "text-muted-foreground"}`}
		>
			<span className="relative flex">
				{icon}
				{own === "footballers" && waiting && (
					<span
						aria-hidden
						className="absolute -top-0.5 -right-1 size-2 rounded-full bg-saved"
					/>
				)}
			</span>
		</button>
	);

	return (
		// A phone held sideways gets the wide layout, which keeps clear of the notch as a whole.
		<div className="fixed inset-x-0 top-0 mx-auto flex h-dvh w-full max-w-[430px] overflow-hidden bg-background text-foreground md:max-w-none md:pr-[env(safe-area-inset-right)] md:pb-[env(safe-area-inset-bottom)] md:pl-[env(safe-area-inset-left)]">
			<div className="contents" inert={Boolean(cover)}>
				<AdminColumn
					shown={columnShown}
					tab={tab}
					onTab={onTab}
					user={user}
					footballers={footballers}
					openId={openId}
					onFootballer={onFootballer}
				/>
				<div className="flex min-w-0 flex-1 flex-col">
					<AdminTopBar
						columnShown={columnShown}
						onColumn={() => setChosen(!columnShown)}
						path={path}
						action={action}
					/>
					{/* Its own stacking: what sticks in a screen must not show through the one over it. */}
					<div className="relative isolate min-h-0 flex-1">
						<main
							key={view}
							data-layer
							tabIndex={-1}
							className={`h-full outline-none ${scrolls}`}
							inert={over.length > 0}
						>
							<div className={column(wide)}>{children}</div>
						</main>
						{over.map(({ key, node, wide }, index) => (
							<Over
								key={key}
								inert={index < over.length - 1}
								className={`absolute inset-0 z-20 bg-background outline-none ${scrolls}`}
							>
								<div className={column(wide ?? false)}>{node}</div>
							</Over>
						))}
					</div>
				</div>
				<nav
					aria-label="Menu główne"
					className="absolute inset-x-5 bottom-[max(12px,env(safe-area-inset-bottom))] flex h-14 rounded-full bg-card/82 px-2 shadow-[inset_0_0_0_1px_var(--border),0_6px_24px_rgba(0,0,0,.35)] backdrop-blur-xl backdrop-saturate-150 md:hidden"
				>
					{item("footballers", "Piłkarze", <Users aria-hidden className="size-[26px]" />)}
					{item("send", "Wyślij klipy", <Upload aria-hidden className="size-[26px]" />)}
					{item(
						"profile",
						"Profil",
						<span
							aria-hidden
							className="flex size-[26px] items-center justify-center rounded-full bg-secondary text-[10px] font-semibold text-foreground"
						>
							{initials(user.name)}
						</span>,
					)}
				</nav>
			</div>
			{cover}
		</div>
	);
}

/**
 * A screen over another takes the focus when it opens and gives it back to what opened it when it
 * closes. When that cannot take it, the screen then on top does.
 */
function Over({
	inert,
	className,
	children,
}: {
	inert: boolean;
	className: string;
	children: ReactNode;
}) {
	const box = useRef<HTMLDivElement>(null);
	/** Read before the screen beneath stops taking the focus. */
	const [opener] = useState(() => document.activeElement);

	useEffect(() => {
		box.current?.focus({ preventScroll: true });
		return () => {
			if (opener instanceof HTMLElement && opener !== document.body) opener.focus();
			// Gone, or not displayed. Focus that is elsewhere already, as in the column, stays there.
			if (!document.activeElement || document.activeElement === document.body) {
				const layers = document.querySelectorAll<HTMLElement>("[data-layer]:not([inert])");
				layers[layers.length - 1]?.focus({ preventScroll: true });
			}
		};
	}, [opener]);

	return (
		<div ref={box} data-layer tabIndex={-1} inert={inert} className={className}>
			{children}
		</div>
	);
}

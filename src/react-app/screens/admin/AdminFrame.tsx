import type { ReactNode } from "react";
import { ClipboardList, Upload, Users } from "lucide-react";
import { useStillPage } from "@/lib/still-page";

export type AdminTab = "footballers" | "send" | "orders" | "profile";

/**
 * The administrator's frame: dark, full height, with the content scrolling inside it. On a phone
 * the menu floats over the foot, on a wide screen it is a column on the left.
 */
export function AdminFrame({
	tab,
	onTab,
	initials,
	waiting,
	view,
	over,
	cover,
	children,
}: {
	tab: AdminTab;
	onTab: (tab: AdminTab) => void;
	initials: string;
	/** Some footballer waits for a reel. */
	waiting: boolean;
	/** Changes with the screen shown, so that the next one starts at its top. */
	view: string;
	/** A screen over the tab, with the menu still in reach. The tab stays as it was beneath it. */
	over?: ReactNode;
	/** A screen over everything, the menu too. */
	cover?: ReactNode;
	children: ReactNode;
}) {
	useStillPage();

	// Room for the menu, which floats over the foot of a phone's screen.
	const scrolls = "overflow-y-auto pb-[calc(max(12px,env(safe-area-inset-bottom))+72px)] md:pb-4";
	const column =
		"mx-auto flex min-h-full w-full max-w-[720px] flex-col gap-4 pt-[max(1rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]";

	const item = (own: AdminTab, label: string, icon: ReactNode) => (
		<button
			type="button"
			aria-label={own === "footballers" && waiting ? `${label}, ktoś czeka na rolkę` : label}
			aria-current={tab === own ? "page" : undefined}
			onClick={() => onTab(own)}
			className={`flex flex-1 items-center justify-center gap-3 rounded-full text-sm md:h-12 md:flex-none md:justify-start md:rounded-lg md:px-3 ${tab === own ? "text-foreground md:bg-secondary" : "text-muted-foreground"}`}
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
			<span className="hidden md:block">{label}</span>
		</button>
	);

	return (
		<div className="fixed inset-x-0 top-0 mx-auto flex h-dvh w-full max-w-[430px] flex-col overflow-hidden bg-background text-foreground md:max-w-none md:flex-row-reverse">
			<div className="relative min-h-0 min-w-0 flex-1" inert={Boolean(cover)}>
				<main key={view} className={`h-full ${scrolls}`} inert={Boolean(over)}>
					<div className={column}>{children}</div>
				</main>
				{over && (
					<div className={`absolute inset-0 bg-background ${scrolls}`}>
						<div className={column}>{over}</div>
					</div>
				)}
			</div>
			<nav
					aria-label="Menu główne"
					inert={Boolean(cover)}
					className="absolute inset-x-5 bottom-[max(12px,env(safe-area-inset-bottom))] flex h-14 rounded-full bg-card/82 px-2 shadow-[inset_0_0_0_1px_var(--border),0_6px_24px_rgba(0,0,0,.35)] backdrop-blur-xl backdrop-saturate-150 md:static md:h-auto md:w-[220px] md:shrink-0 md:flex-col md:gap-1 md:rounded-none md:border-r md:bg-transparent md:px-2 md:py-4 md:shadow-none md:backdrop-blur-none"
				>
					{item("footballers", "Piłkarze", <Users aria-hidden className="size-[26px]" />)}
					{item("send", "Wyślij klipy", <Upload aria-hidden className="size-[26px]" />)}
					{item("orders", "Zamówienia", <ClipboardList aria-hidden className="size-[26px]" />)}
					{item(
						"profile",
						"Profil",
						<span
							aria-hidden
							className="flex size-[26px] items-center justify-center rounded-full bg-secondary text-[10px] font-semibold text-foreground"
						>
							{initials}
						</span>,
					)}
			</nav>
			{cover}
		</div>
	);
}

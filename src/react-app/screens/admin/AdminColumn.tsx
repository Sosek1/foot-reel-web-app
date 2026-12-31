// The side column on a wide screen: every footballer a click away.
import { Clapperboard } from "lucide-react";
import type { ListedFootballer, User } from "@/lib/api";
import { initials } from "@/lib/initials";
import type { AdminTab } from "./AdminFrame";

const ITEM =
	"flex min-h-11 w-full shrink-0 items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-sidebar-accent";

export function AdminColumn({
	shown,
	tab,
	onTab,
	user,
	footballers,
	openId,
	onFootballer,
}: {
	shown: boolean;
	tab: AdminTab;
	onTab: (tab: AdminTab) => void;
	user: User;
	/** In alphabetical order; accounts that are no footballer's are not here. */
	footballers: ListedFootballer[];
	/** Whose page is open. */
	openId: string | null;
	onFootballer: (footballer: ListedFootballer) => void;
}) {
	const active = (is: boolean) => (is ? "bg-sidebar-accent" : "");

	return (
		<nav
			aria-label="Menu boczne"
			className={`hidden w-64 shrink-0 flex-col gap-1 border-r bg-sidebar p-2 text-sidebar-foreground ${shown ? "md:flex" : ""}`}
		>
			<button type="button" onClick={() => onTab("footballers")} className={`${ITEM} py-2`}>
				<span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
					<Clapperboard aria-hidden className="size-4" />
				</span>
				<span className="flex flex-col leading-tight">
					<span className="font-medium">Foot Reel</span>
					<span className="text-muted-foreground">Administrator</span>
				</span>
			</button>
			<button
				type="button"
				aria-current={tab === "footballers" && openId === null ? "page" : undefined}
				onClick={() => onTab("footballers")}
				className={`${ITEM} mt-2 font-medium ${active(tab === "footballers" && openId === null)}`}
			>
				Piłkarze
			</button>
			<ul className="ml-3 flex min-h-0 shrink flex-col gap-0.5 overflow-y-auto border-l pl-2">
				{footballers.map((footballer) => (
					<li key={footballer.id}>
						<button
							type="button"
							aria-current={openId === footballer.id ? "page" : undefined}
							onClick={() => onFootballer(footballer)}
							className={`${ITEM} min-h-8 ${active(openId === footballer.id)}`}
						>
							<span className="min-w-0 flex-1 truncate">{footballer.name}</span>
							{footballer.waiting > 0 && (
								<>
									<span aria-hidden className="size-2 shrink-0 rounded-full bg-saved" />
									<span className="sr-only">czeka na montaż</span>
								</>
							)}
						</button>
					</li>
				))}
			</ul>
			<button
				type="button"
				aria-current={tab === "send" ? "page" : undefined}
				onClick={() => onTab("send")}
				className={`${ITEM} font-medium ${active(tab === "send")}`}
			>
				Wyślij klipy
			</button>
			<button
				type="button"
				aria-current={tab === "profile" ? "page" : undefined}
				onClick={() => onTab("profile")}
				className={`${ITEM} mt-auto py-2 ${active(tab === "profile")}`}
			>
				<span
					aria-hidden
					className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium"
				>
					{initials(user.name)}
				</span>
				<span className="flex min-w-0 flex-col leading-tight">
					<span className="truncate font-medium">{user.name}</span>
					<span className="truncate text-xs text-muted-foreground">{user.email}</span>
				</span>
			</button>
		</nav>
	);
}

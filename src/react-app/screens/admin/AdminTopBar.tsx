// The bar over a wide screen: the column's button, the path to here and at most one action.
import { Fragment, type ReactNode } from "react";
import { ChevronRight, PanelLeft } from "lucide-react";

/** A part of the path. The last one names this screen and leads nowhere. */
export type Crumb = { text: string; onClick?: () => void };

export function AdminTopBar({
	columnShown,
	onColumn,
	path,
	action,
}: {
	columnShown: boolean;
	onColumn: () => void;
	path: Crumb[];
	action: ReactNode;
}) {
	return (
		<header className="hidden h-16 shrink-0 items-center gap-4 border-b pr-6 pl-3 md:flex">
			<div className="flex min-w-0 flex-1 items-center gap-2">
				<button
					type="button"
					aria-label="Pokaż lub ukryj menu"
					aria-expanded={columnShown}
					onClick={onColumn}
					className="flex size-9 shrink-0 items-center justify-center rounded-lg hover:bg-accent"
				>
					<PanelLeft aria-hidden className="size-4" />
				</button>
				<span aria-hidden className="mr-2 h-4 w-px shrink-0 bg-border" />
				<nav aria-label="Ścieżka" className="flex min-w-0 items-center gap-2 text-sm">
					{path.map(({ text, onClick }, index) => (
						<Fragment key={index}>
							{index > 0 && (
								<ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
							)}
							{onClick ? (
								<button
									type="button"
									onClick={onClick}
									className="min-h-9 max-w-60 truncate text-muted-foreground hover:text-foreground"
								>
									{text}
								</button>
							) : (
								<h1 aria-current="page" className="truncate">
									{text}
								</h1>
							)}
						</Fragment>
					))}
				</nav>
			</div>
			<div className="shrink-0">{action}</div>
		</header>
	);
}

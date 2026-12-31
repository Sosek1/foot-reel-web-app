// The footballers on a wide screen.
import { ChevronRight } from "lucide-react";
import { ordersText } from "@/lib/footballers";
import { initials } from "@/lib/initials";
import type { Row } from "./Footballers";

/** Columns that go when the table itself is narrow. */
const EXTRA = "hidden @min-[560px]:table-cell";

export function FootballersTable({
	rows,
	onOpen,
}: {
	rows: Row[];
	onOpen: (row: Row) => void;
}) {
	return (
		<div className="overflow-hidden rounded-xl bg-card">
			<table className="w-full table-fixed text-left text-sm">
				<thead className="text-muted-foreground">
					<tr className="h-11 border-b">
						<th scope="col" className="px-4 font-normal">
							Piłkarz
						</th>
						<th scope="col" className="w-44 px-2 font-normal">
							Czeka na montaż
						</th>
						<th scope="col" className={`w-32 px-2 font-normal ${EXTRA}`}>
							Gotowe rolki
						</th>
						<th scope="col" className={`w-20 px-2 font-normal ${EXTRA}`}>
							Klipy
						</th>
						<td className="w-12" />
					</tr>
				</thead>
				<tbody>
					{rows.map((row) => {
						const name = row.name ?? "Nieznany piłkarz";
						return (
							// The whole row for a pointer; the name's button for the keyboard, whose click
							// arrives here too.
							<tr
								key={row.id}
								onClick={() => onOpen(row)}
								className="h-16 cursor-pointer border-b last:border-0 hover:bg-accent"
							>
								<td className="px-4">
									<span className="flex min-w-0 items-center gap-3">
										<span
											aria-hidden
											className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-[13px] font-medium"
										>
											{row.name === null ? "?" : initials(row.name)}
										</span>
										<span className="flex min-w-0 flex-col items-start">
											<button type="button" className="max-w-full truncate font-medium">
												{name}
											</button>
											<span className="max-w-full truncate text-muted-foreground">{row.email}</span>
										</span>
									</span>
								</td>
								<td className="px-2">
									{row.waiting === 0 ? (
										<span className="text-muted-foreground">Nic</span>
									) : (
										<span className="flex items-center gap-2">
											{row.name !== null && (
												<span aria-hidden className="size-2 shrink-0 rounded-full bg-saved" />
											)}
											{ordersText(row.waiting)}
										</span>
									)}
								</td>
								<td className={`px-2 tabular-nums ${EXTRA}`}>{row.reels}</td>
								<td className={`px-2 tabular-nums ${EXTRA}`}>{row.clips}</td>
								<td className="px-2 text-muted-foreground">
									<ChevronRight aria-hidden className="ml-auto size-4" />
								</td>
							</tr>
						);
					})}
				</tbody>
			</table>
			{rows.length === 0 && (
				<p className="px-4 py-9 text-center text-sm text-muted-foreground">
					Nie ma takiego piłkarza.
				</p>
			)}
		</div>
	);
}

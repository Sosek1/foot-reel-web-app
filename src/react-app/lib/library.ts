// What each filter of "Klipy" holds. A clip that is saved and in a reel is in both.

export type LibraryFilter = "new" | "saved" | "inReel" | "all";

type Sets = {
	watched: ReadonlySet<string>;
	saved: ReadonlySet<string>;
	inReel: ReadonlySet<string>;
};

/** The clips of each filter, in the pool's order. New means not watched, saved or used. */
export function library<T extends { id: string }>(
	pool: T[],
	{ watched, saved, inReel }: Sets,
): Record<LibraryFilter, T[]> {
	return {
		new: pool.filter(({ id }) => !watched.has(id) && !saved.has(id) && !inReel.has(id)),
		saved: pool.filter(({ id }) => saved.has(id)),
		inReel: pool.filter(({ id }) => inReel.has(id)),
		all: pool,
	};
}

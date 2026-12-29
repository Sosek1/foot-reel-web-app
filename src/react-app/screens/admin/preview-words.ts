/** How a preview calls what it shows. */
export type PreviewWords = { label: string; gone: string; failed: string };

export const CLIP_WORDS: PreviewWords = {
	label: "Podgląd klipu",
	gone: "Tego klipu już nie ma",
	failed: "Nie udało się odtworzyć klipu.",
};

export const REEL_WORDS: PreviewWords = {
	label: "Podgląd rolki",
	gone: "Tej rolki już nie ma",
	failed: "Nie udało się odtworzyć rolki.",
};

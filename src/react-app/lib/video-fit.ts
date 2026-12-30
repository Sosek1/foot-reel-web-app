// Whether a clip fills its box and loses its edges, or is shown whole.

type Size = { width: number; height: number };

const UPRIGHT = 9 / 16;
/** How far from 9:16 a clip may be to count as made for a phone. */
const PROPORTION = 0.03;
/** The most of the width, and of the height, that filling may cut off. */
const MAX_WIDTH_CUT = 0.2;
const MAX_HEIGHT_CUT = 0.08;
/** The limits count; this covers what dividing loses. */
const ROUNDING = 1e-9;

export function videoFit(clip: Size, box: Size): "cover" | "contain" {
	const own = clip.width / clip.height;
	const space = box.width / box.height;
	// A missing or zero size gives no number or no proportion.
	if (!(own > 0 && space > 0)) return "contain";
	if (Math.abs(own / UPRIGHT - 1) > PROPORTION + ROUNDING) return "contain";
	const fits =
		space < own
			? 1 - space / own <= MAX_WIDTH_CUT + ROUNDING
			: 1 - own / space <= MAX_HEIGHT_CUT + ROUNDING;
	return fits ? "cover" : "contain";
}

type Video = {
	videoWidth: number;
	videoHeight: number;
	clientWidth: number;
	clientHeight: number;
	style: { objectFit: string };
};

/** Set on the element, which is reused: again with each new clip and each new size of its box. */
export function fitVideo(video: Video) {
	video.style.objectFit = videoFit(
		{ width: video.videoWidth, height: video.videoHeight },
		{ width: video.clientWidth, height: video.clientHeight },
	);
}

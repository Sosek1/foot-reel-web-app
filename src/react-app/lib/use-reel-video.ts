// The link of an order's reel, and what happens when it does not play. Never log the link.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { api } from "./api.ts";
import { afterFailure, STALL_LIMIT_MS } from "./watching.ts";

export type ReelProblem = "failed" | "gone" | null;

export function useReelVideo({
	orderId,
	initialUrl,
	video,
	shouldPlay,
	onGone,
	onRefused,
}: {
	orderId: string;
	/** A link already at hand, so that a start needs no waiting. */
	initialUrl?: string;
	video: RefObject<HTMLVideoElement | null>;
	/** A video that should play and neither moves nor downloads has failed. */
	shouldPlay: boolean;
	/** The reel was removed. */
	onGone: () => void;
	onRefused: (status: 401 | 403) => void;
}) {
	/** The number makes a new element. */
	const [source, setSource] = useState({ url: initialUrl, load: 0 });
	const [problem, setProblem] = useState<ReelProblem>(null);
	const failedAt = useRef<number | undefined>(undefined);
	const asking = useRef(false);
	/** Read when an answer comes: a new callback must never ask for a new link and restart the reel. */
	const callbacks = useRef({ onGone, onRefused });
	useLayoutEffect(() => {
		callbacks.current = { onGone, onRefused };
	});

	/** A new link, or the problem that stands in its way. */
	const ask = useCallback(async () => {
		if (asking.current) return;
		asking.current = true;
		let result = await api<{ url: string }>(`/api/orders/${orderId}/reel/link`);
		// Once by itself, as for a video that fails.
		if (!result.ok && (result.status === 0 || result.status >= 500)) {
			result = await api<{ url: string }>(`/api/orders/${orderId}/reel/link`);
		}
		asking.current = false;
		if (result.ok) {
			const { url } = result.data;
			setSource((old) => ({ url, load: old.load + 1 }));
			setProblem(null);
		} else if (result.status === 401 || result.status === 403) {
			callbacks.current.onRefused(result.status);
		}
		else if (result.status === 404) {
			setProblem("gone");
			callbacks.current.onGone();
		} else setProblem("failed");
	}, [orderId]);

	useEffect(() => {
		if (!initialUrl) void Promise.resolve().then(ask);
	}, [initialUrl, ask]);

	const fail = useCallback(() => {
		if (asking.current) return;
		const before = failedAt.current;
		failedAt.current = Date.now();
		if (afterFailure(before, Date.now()) === "retry") void ask();
		else setProblem("failed");
	}, [ask]);

	const retry = useCallback(() => {
		setProblem(null);
		failedAt.current = Date.now();
		void ask();
	}, [ask]);

	useEffect(() => {
		if (!shouldPlay || problem || !source.url) return;
		let seen = "";
		let since = Date.now();
		const timer = setInterval(() => {
			const element = video.current;
			if (!element) return;
			const { buffered } = element;
			const progress = `${element.currentTime}:${buffered.length ? buffered.end(buffered.length - 1) : 0}`;
			if (progress !== seen || asking.current) {
				seen = progress;
				since = Date.now();
			} else if (Date.now() - since >= STALL_LIMIT_MS) {
				since = Date.now();
				fail();
			}
		}, 500);
		return () => clearInterval(timer);
	}, [shouldPlay, problem, source, video, fail]);

	return { source, problem, fail, retry };
}

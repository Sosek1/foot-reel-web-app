import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiResult, Footballer } from "@/lib/api";
import { createUpload, type UploadItem } from "@/lib/upload";
import { uploadSteps } from "@/lib/upload-steps";

/** How long logging out waits for the files it takes back. */
const CLEAR_MS = 5000;

type Queue = ReturnType<typeof createUpload<File>>;

/**
 * The files on their way to one footballer. It lives above the tabs, so that looking elsewhere in
 * the panel neither stops nor forgets them.
 */
export function useUpload(onRefused: (result: ApiResult<unknown>) => void) {
	const [recipient, setRecipient] = useState<Footballer | null>(null);
	const [items, setItems] = useState<UploadItem[]>([]);
	/** How many files were chosen at once when they did not fit. */
	const [tooMany, setTooMany] = useState<number | null>(null);
	/** A sending ended with files still not sent. */
	const [incomplete, setIncomplete] = useState(false);
	const queue = useRef<{ id: string; upload: Queue } | null>(null);
	/** The same list, for what has to know it at once. */
	const latest = useRef<UploadItem[]>([]);

	useEffect(() => () => queue.current?.upload.stop(), []);

	const reset = useCallback(() => {
		latest.current = [];
		setItems([]);
		setTooMany(null);
		setIncomplete(false);
	}, []);

	/** Whose files these are from now on. Another footballer's list starts empty. */
	const choose = useCallback(
		(footballer: Footballer | null) => {
			setRecipient(footballer);
			if (queue.current?.id === footballer?.id) return;
			queue.current?.upload.stop();
			queue.current = null;
			reset();
			if (!footballer) return;
			const own: { id: string; upload: Queue } = {
				id: footballer.id,
				upload: createUpload<File>(
					uploadSteps(`/api/admin/footballers/${footballer.id}/clips`, onRefused),
					(changed) => {
						if (queue.current !== own) return;
						latest.current = changed;
						setItems(changed);
					},
				),
			};
			queue.current = own;
		},
		[onRefused, reset],
	);

	const add = useCallback((files: File[]) => {
		if (!queue.current || files.length === 0) return;
		setIncomplete(false);
		setTooMany(queue.current.upload.add(files) === false ? files.length : null);
	}, []);

	const publish = useCallback(async () => {
		const own = queue.current;
		if (!own) return;
		setIncomplete(false);
		await own.upload.publish();
		if (queue.current === own) {
			setIncomplete(latest.current.some((item) => item.state === "ready"));
		}
	}, []);

	/** Takes back every file. Ends when they are deleted, or after a few seconds at the latest. */
	const clear = useCallback(async () => {
		const deleted = queue.current?.upload.clear();
		reset();
		await Promise.race([deleted, new Promise((resolve) => setTimeout(resolve, CLEAR_MS))]);
	}, [reset]);

	const count = (...states: UploadItem["state"][]) =>
		items.filter((item) => states.includes(item.state)).length;
	const onTheWay = count("waiting", "sending");
	const publishing = count("publishing") > 0;
	/** Something a closed page would interrupt or lose. */
	const unfinished = onTheWay > 0 || count("ready", "publishing") > 0;

	return {
		recipient,
		items,
		tooMany,
		incomplete,
		/** The footballer may already have some of the ready files. */
		unclear: items.some((item) => item.unclear),
		onTheWay,
		publishing,
		unfinished,
		/** Also the failed files, which the footballer does not have either. */
		unsent: unfinished || count("failed") > 0,
		/** Everything that could be sent has been, and it was something. */
		done: count("added") > 0 && onTheWay === 0 && count("ready", "publishing") === 0,
		choose,
		add,
		publish,
		clear,
		retry: useCallback((id: string) => void queue.current?.upload.retry(id), []),
		remove: useCallback((id: string) => queue.current?.upload.remove(id), []),
		tidy: useCallback(() => queue.current?.upload.tidy(), []),
	};
}

export type Upload = ReturnType<typeof useUpload>;

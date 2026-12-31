import { useCallback, useEffect, useState } from "react";
import type { ApiResult, Footballer, FootballerList, PageFootballer, PoolClip } from "@/lib/api";
import { someoneWaits, startTab, type PageTab } from "@/lib/footballers";
import { initials } from "@/lib/initials";
import { useBack } from "@/lib/use-back";
import { useFresh } from "@/lib/use-fresh";
import { useOnChange } from "@/lib/use-on-change";
import { useReelUpload } from "@/lib/use-reel-upload";
import { useUpload } from "@/lib/use-upload";
import { AdminClipPreview } from "./admin/AdminClipPreview";
import { AdminFrame, type AdminTab, type Layer } from "./admin/AdminFrame";
import { AdminOrderScreen } from "./admin/AdminOrder";
import { AdminProfile } from "./admin/AdminProfile";
import { DiscardDialog } from "./admin/DiscardDialog";
import { FootballerPage } from "./admin/FootballerPage";
import { CLIP_WORDS, REEL_WORDS } from "./admin/preview-words";
import { ReelReview } from "./admin/ReelReview";
import { Footballers } from "./admin/Footballers";
import { SendClips } from "./admin/SendClips";
import type { ScreenProps } from "./types";

/** The screens over the tabs, in the order they can be opened. */
type Over =
	| { kind: "footballer"; footballer: PageFootballer; startsOn: PageTab }
	| { kind: "order"; id: string; createdAt: string }
	| {
			kind: "preview";
			footballerId: string;
			clipId: string;
			name: string;
			/** Set when opened from a pool, where the clip can also be deleted. */
			pooled?: { clip: PoolClip; footballerName: string };
	  }
	| { kind: "reel"; orderId: string; reelId: string; name: string }
	| {
			kind: "review";
			orderId: string;
			file: File;
			footballerName: string;
			orderedAt: string;
			replaces: boolean;
	  };

/** Whether a question concerns the reel: not at all, only an unfinished one, or a failed one too. */
type ReelAtStake = "none" | "unfinished" | "any";

/** How long logging out waits for the reel to be taken back. */
const CANCEL_MS = 5000;

export function AdminScreen({
	user,
	onLogOut,
	onRefused,
}: ScreenProps & { onRefused: (status: 401 | 403) => void }) {
	const [tab, setTab] = useState<AdminTab>("footballers");
	/** Grows when a clip may have left the open pool. */
	const [poolVersion, setPoolVersion] = useState(0);
	/** Grows when a removal of a reel was answered. */
	const [ordersVersion, setOrdersVersion] = useState(0);
	const { back, screens } = useBack<Over>();

	/** Leaves the screen if the server no longer lets this person in. */
	const refused = useCallback(
		(result: ApiResult<unknown>) => {
			if (result.ok || (result.status !== 401 && result.status !== 403)) return false;
			onRefused(result.status);
			return true;
		},
		[onRefused],
	);

	const hold = useCallback((held: boolean) => back.block(held), [back]);
	const upload = useUpload(refused);
	const reel = useReelUpload(refused);
	/** What to do if the unsent may go, while that is being asked. */
	const [discard, setDiscard] = useState<{ then: () => void; reel: ReelAtStake } | null>(null);
	const [loggingOut, setLoggingOut] = useState(false);
	const { unsent, unfinished, publishing, clear } = upload;
	const reelState = reel.current?.state ?? null;
	const { cancel, stateNow } = reel;

	/** The reel's state when this question concerns it, or null. */
	const atStake = (asked: ReelAtStake) =>
		reelState === null || reelState === "sent" || asked === "none"
			? null
			: reelState === "failed" && asked === "unfinished"
				? null
				: reelState;

	/** Changing the recipient of clips: asks first when there is something to lose. */
	function leaving(then: () => void) {
		const go = () => {
			void clear();
			then();
		};
		if (unsent) setDiscard({ then: go, reel: "none" });
		else go();
	}

	/** Logging out takes everything back first, while there is still a session to do it with. */
	function logOut() {
		const go = async () => {
			setLoggingOut(true);
			// The reel may have moved on while the question was open.
			const state = stateNow();
			const stopped =
				state === null || state === "sent"
					? true
					: await Promise.race([
							cancel(),
							// What was never confirmed cannot reach the footballer, however long this takes.
							new Promise<boolean>((resolve) =>
								setTimeout(resolve, CANCEL_MS, state !== "unclear"),
							),
						]);
			// Goes on only when the reel was stopped or had arrived already.
			if (!stopped && stateNow() !== "sent") return setLoggingOut(false);
			await clear();
			onLogOut();
		};
		if (unsent || (reelState !== null && reelState !== "sent")) {
			setDiscard({ then: () => void go(), reel: "any" });
		} else void go();
	}

	// One list for the panel: the footballers, the choice of a recipient and the menu's dot.
	const listed = useFresh<FootballerList>("/api/admin/footballers", refused);
	const { refresh } = listed;
	// Refreshed when it is come to, when a screen over the tabs closes, and whenever the counts
	// may have changed: a reel added or removed, clips sent or one deleted.
	useOnChange(tab === "footballers" || tab === "send" ? tab : null, refresh);
	const covered = screens.length > 0;
	useOnChange(covered, () => {
		if (!covered) refresh();
	});
	useOnChange(reelState, refresh);
	useOnChange(ordersVersion, refresh);
	useOnChange(poolVersion, refresh);
	useOnChange(publishing, refresh);
	const listing = {
		list: listed.state,
		onRetry: listed.retry,
		onRefresh: listed.refresh,
		onAnew: listed.anew,
	};

	// Safari on an iPhone does not ask.
	const anyUnfinished = unfinished || reel.unfinished;
	useEffect(() => {
		if (!anyUnfinished) return;
		const warn = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, [anyUnfinished]);

	// The phone's Back would leave the app with the files.
	const reelPublishing = reel.publishing;
	useEffect(() => {
		back.guard(
			anyUnfinished
				? () => {
						// Sending lasts seconds, and nothing is taken back in the middle of it.
						if (publishing || reelPublishing) return;
						setDiscard({
							then: () => {
								void clear();
								// A failed reel was not asked about, so it stays.
								if (stateNow() !== "failed") void cancel();
							},
							reel: "unfinished",
						});
					}
				: null,
		);
	}, [back, anyUnfinished, publishing, reelPublishing, clear, cancel, stateNow]);

	// The question follows the reel: once it has arrived and nothing else is at stake, it goes.
	if (discard && discard.reel !== "none" && !atStake(discard.reel) && !unsent) setDiscard(null);

	// A file dropped anywhere in the panel is never opened by the browser.
	const { add, done } = upload;
	const takesFiles = tab === "send" && !done;
	useEffect(() => {
		const files = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;
		const over = (event: DragEvent) => {
			if (files(event)) event.preventDefault();
		};
		const drop = (event: DragEvent) => {
			if (!files(event)) return;
			event.preventDefault();
			if (takesFiles) add([...event.dataTransfer!.files]);
		};
		window.addEventListener("dragover", over);
		window.addEventListener("drop", drop);
		return () => {
			window.removeEventListener("dragover", over);
			window.removeEventListener("drop", drop);
		};
	}, [add, takesFiles]);

	/** Opens sending with this footballer chosen, dropping another's files only if that is agreed. */
	function sendTo(footballer: Footballer) {
		const show = () => {
			if (done) upload.tidy();
			upload.choose(footballer);
			setTab("send");
			back.clear();
		};
		if (upload.recipient && upload.recipient.id !== footballer.id) leaving(show);
		else show();
	}

	const page = screens.find((screen) => screen.kind === "footballer");
	const order = screens.find((screen) => screen.kind === "order");
	const preview = screens.find((screen) => screen.kind === "preview");
	const reelPreview = screens.find((screen) => screen.kind === "reel");
	const review = screens.find((screen) => screen.kind === "review");

	const layers: Layer[] = [];
	if (page) {
		const { footballer } = page;
		layers.push({
			key: footballer.id,
			node: (
				<FootballerPage
					footballer={footballer}
					startsOn={page.startsOn}
					version={poolVersion}
					ordersVersion={ordersVersion}
					upload={reelState}
					orderOpen={Boolean(order)}
					covered={Boolean(order ?? preview)}
					onRefused={refused}
					onHold={hold}
					sending={publishing}
					onSend={() => {
						const { id, name, email } = footballer;
						if (name !== null && email !== null) sendTo({ id, name, email });
					}}
					onPreview={(clip) =>
						back.open({
							kind: "preview",
							footballerId: footballer.id,
							clipId: clip.id,
							name: clip.name,
							pooled: { clip, footballerName: footballer.name ?? "Nieznany piłkarz" },
						})
					}
					onOpenOrder={({ id, createdAt }) => back.open({ kind: "order", id, createdAt })}
					onBack={back.close}
				/>
			),
		});
	}
	if (order) {
		layers.push({
			key: order.id,
			node: (
				<AdminOrderScreen
					orderId={order.id}
					uploading={reel.unfinished ? "reel" : unfinished ? "clips" : null}
					reel={reel}
					onCheck={(sent, file) =>
						back.open({
							kind: "review",
							orderId: sent.id,
							file,
							footballerName: sent.footballer.name ?? "Nieznany piłkarz",
							orderedAt: sent.createdAt,
							replaces: sent.reel !== null,
						})
					}
					onPreviewReel={(reelId, name) =>
						back.open({ kind: "reel", orderId: order.id, reelId, name })
					}
					onRefused={refused}
					onRemovalAnswered={() => setOrdersVersion((version) => version + 1)}
					onPreview={(footballerId, clipId, name) =>
						back.open({ kind: "preview", footballerId, clipId, name })
					}
					onBack={back.close}
				/>
			),
		});
	}

	return (
		<AdminFrame
			tab={tab}
			// Also the open one: it closes what is over it.
			onTab={(next) => {
				// Once seen, what was sent is not shown again, and with nothing left the next files may be
				// anyone's. A sending that ended while another tab was open is still to be seen.
				if (tab === "send" && done) {
					upload.tidy();
					if (!upload.items.some((item) => item.state === "failed")) upload.choose(null);
				}
				setTab(next);
				back.clear();
			}}
			initials={initials(user.name)}
			waiting={listed.state.kind === "loaded" && someoneWaits(listed.state.data)}
			view={tab}
			over={layers}
			cover={
				preview ? (
					<AdminClipPreview
						linkPath={`/api/admin/footballers/${preview.footballerId}/clips/${preview.clipId}/link`}
						words={CLIP_WORDS}
						name={preview.name}
						pool={
							preview.pooled && {
								...preview.pooled,
								footballerId: preview.footballerId,
								onChanged: () => setPoolVersion((version) => version + 1),
							}
						}
						onRefused={refused}
						onClose={back.close}
					/>
				) : reelPreview ? (
					<AdminClipPreview
						linkPath={`/api/admin/orders/${reelPreview.orderId}/reel/${reelPreview.reelId}/link`}
						words={REEL_WORDS}
						name={reelPreview.name}
						onRefused={refused}
						onClose={back.close}
					/>
				) : (
					review && (
						<ReelReview
							file={review.file}
							footballerName={review.footballerName}
							orderedAt={review.orderedAt}
							replaces={review.replaces}
							busy={reel.unfinished}
							onSend={() => {
								reel.start(review.orderId, review.file);
								back.close();
							}}
							onClose={back.close}
						/>
					)
				)
			}
		>
			{tab === "footballers" && (
				<Footballers
					{...listing}
					onRefused={refused}
					onOpen={(footballer) =>
						back.open({
							kind: "footballer",
							footballer: {
								id: footballer.id,
								name: footballer.name,
								email: footballer.email,
							},
							startsOn: startTab(footballer),
						})
					}
				/>
			)}
			{tab === "send" && (
				<SendClips
					upload={upload}
					listing={listing}
					onRefused={refused}
					onChangeRecipient={() => leaving(() => upload.choose(null))}
					onSeeClips={(footballer) => {
						upload.tidy();
						setTab("footballers");
						back.open({ kind: "footballer", footballer, startsOn: "clips" });
					}}
				/>
			)}
			{tab === "profile" && (
				<AdminProfile
					user={user}
					busy={publishing || reel.publishing || loggingOut}
					onLogOut={logOut}
				/>
			)}
			{discard && (
				<DiscardDialog
					clips={unsent}
					unclear={upload.unclear}
					reel={atStake(discard.reel)}
					onClose={() => setDiscard(null)}
					onDiscard={() => {
						setDiscard(null);
						discard.then();
					}}
				/>
			)}
		</AdminFrame>
	);
}

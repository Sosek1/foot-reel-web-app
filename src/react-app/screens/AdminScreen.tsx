import { useCallback, useEffect, useState } from "react";
import type { ApiResult, Footballer, PoolClip } from "@/lib/api";
import { initials } from "@/lib/initials";
import { useBack } from "@/lib/use-back";
import { useUpload } from "@/lib/use-upload";
import { AdminClipPreview } from "./admin/AdminClipPreview";
import { AdminFrame, type AdminTab } from "./admin/AdminFrame";
import { AdminOrderScreen } from "./admin/AdminOrder";
import { AdminOrders } from "./admin/AdminOrders";
import { AdminProfile } from "./admin/AdminProfile";
import { DiscardDialog } from "./admin/DiscardDialog";
import { FootballerClips } from "./admin/FootballerClips";
import { Footballers } from "./admin/Footballers";
import { SendClips } from "./admin/SendClips";
import type { ScreenProps } from "./types";

/** The screens over the tabs, in the order they can be opened. */
type Over =
	| { kind: "footballer"; footballer: Footballer }
	| { kind: "order"; id: string }
	| {
			kind: "preview";
			footballerId: string;
			clipId: string;
			name: string;
			/** Set when opened from a pool, where the clip can also be deleted. */
			pooled?: { clip: PoolClip; footballerName: string };
	  };

export function AdminScreen({
	user,
	onLogOut,
	onRefused,
}: ScreenProps & { onRefused: (status: 401 | 403) => void }) {
	const [tab, setTab] = useState<AdminTab>("footballers");
	/** Grows when a clip may have left the open pool. */
	const [poolVersion, setPoolVersion] = useState(0);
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
	/** What to do if the unsent files may go, while that is being asked. */
	const [discard, setDiscard] = useState<(() => void) | null>(null);
	const [loggingOut, setLoggingOut] = useState(false);
	const { unsent, unfinished, publishing, clear } = upload;

	/** Asks first when there is something to lose, and then takes the files back. */
	function leaving(then: (cleared: Promise<void>) => void) {
		const go = () => then(clear());
		if (unsent) setDiscard(() => go);
		else go();
	}

	// Safari on an iPhone does not ask.
	useEffect(() => {
		if (!unfinished) return;
		const warn = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, [unfinished]);

	// The phone's Back would leave the app with the files.
	useEffect(() => {
		back.guard(
			unfinished
				? () => {
						// Sending lasts seconds, and nothing is taken back in the middle of it.
						if (!publishing) setDiscard(() => () => void clear());
					}
				: null,
		);
	}, [back, unfinished, publishing, clear]);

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
			view={tab}
			over={
				page ? (
					<FootballerClips
						key={page.footballer.id}
						footballer={page.footballer}
						version={poolVersion}
						covered={Boolean(preview)}
						onRefused={refused}
						onHold={hold}
						sending={publishing}
						onSend={() => sendTo(page.footballer)}
						onPreview={(clip) =>
							back.open({
								kind: "preview",
								footballerId: page.footballer.id,
								clipId: clip.id,
								name: clip.name,
								pooled: { clip, footballerName: page.footballer.name },
							})
						}
						onBack={back.close}
					/>
				) : (
					order && (
						<AdminOrderScreen
							key={order.id}
							orderId={order.id}
							uploading={unfinished}
							onRefused={refused}
							onPreview={(footballerId, clipId, name) =>
								back.open({ kind: "preview", footballerId, clipId, name })
							}
							onBack={back.close}
						/>
					)
				)
			}
			cover={
				preview && (
					<AdminClipPreview
						footballerId={preview.footballerId}
						clipId={preview.clipId}
						name={preview.name}
						pool={
							preview.pooled && {
								...preview.pooled,
								onChanged: () => setPoolVersion((version) => version + 1),
							}
						}
						onRefused={refused}
						onClose={back.close}
					/>
				)
			}
		>
			{tab === "footballers" && (
				<Footballers
					onRefused={refused}
					onOpen={(footballer) => back.open({ kind: "footballer", footballer })}
				/>
			)}
			{tab === "send" && (
				<SendClips
					upload={upload}
					onRefused={refused}
					onChangeRecipient={() => leaving(() => upload.choose(null))}
					onSeeClips={(footballer) => {
						upload.tidy();
						setTab("footballers");
						back.open({ kind: "footballer", footballer });
					}}
				/>
			)}
			{tab === "orders" && (
				<AdminOrders onRefused={refused} onOpen={(id) => back.open({ kind: "order", id })} />
			)}
			{tab === "profile" && (
				<AdminProfile
					user={user}
					busy={publishing || loggingOut}
					// Logging out waits, because taking the files back needs the session.
					onLogOut={() =>
						leaving((cleared) => {
							setLoggingOut(true);
							void cleared.then(onLogOut);
						})
					}
				/>
			)}
			{discard && (
				<DiscardDialog
					unclear={upload.unclear}
					onClose={() => setDiscard(null)}
					onDiscard={() => {
						setDiscard(null);
						discard();
					}}
				/>
			)}
		</AdminFrame>
	);
}

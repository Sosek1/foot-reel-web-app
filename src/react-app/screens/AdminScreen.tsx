import { useCallback, useState } from "react";
import type { ApiResult, Footballer, PoolClip } from "@/lib/api";
import { initials } from "@/lib/initials";
import { useBack } from "@/lib/use-back";
import { AdminClipPreview } from "./admin/AdminClipPreview";
import { AdminFrame, type AdminTab } from "./admin/AdminFrame";
import { AdminOrderScreen } from "./admin/AdminOrder";
import { AdminOrders } from "./admin/AdminOrders";
import { AdminProfile } from "./admin/AdminProfile";
import { FootballerClips } from "./admin/FootballerClips";
import { Footballers } from "./admin/Footballers";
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

	const page = screens.find((screen) => screen.kind === "footballer");
	const order = screens.find((screen) => screen.kind === "order");
	const preview = screens.find((screen) => screen.kind === "preview");

	return (
		<AdminFrame
			tab={tab}
			// Also the open one: it closes what is over it.
			onTab={(next) => {
				setTab(next);
				back.clear();
			}}
			initials={initials(user.name)}
			view={tab}
			// The menu is hidden over a pool, because an upload lives there.
			menu={!page}
			over={
				page ? (
					<FootballerClips
						key={page.footballer.id}
						footballer={page.footballer}
						version={poolVersion}
						covered={Boolean(preview)}
						onRefused={refused}
						onHold={hold}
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
			{tab === "orders" && (
				<AdminOrders onRefused={refused} onOpen={(id) => back.open({ kind: "order", id })} />
			)}
			{tab === "profile" && <AdminProfile user={user} onLogOut={onLogOut} />}
		</AdminFrame>
	);
}

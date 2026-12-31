// The "Wyślij klipy" tab: choose the footballer, watch the files arrive, send them all at once.
import { useId, useState } from "react";
import { ChevronRight, CircleCheck, Upload as UploadIcon, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ApiResult, Footballer, FootballerList } from "@/lib/api";
import type { Fresh } from "@/lib/fresh";
import { initials } from "@/lib/initials";
import { MAX_FILES, type UploadItem } from "@/lib/upload";
import type { Upload } from "@/lib/use-upload";
import { REASONS } from "@/lib/sending";
import { clipsText } from "@/lib/watching";
import { AddFootballerDialog } from "./AddFootballerDialog";
import { PasswordDialog, type Credentials } from "./PasswordDialog";
import { StaleNotice } from "./StaleNotice";

function stateText({ state, percent, reason }: UploadItem) {
	switch (state) {
		case "waiting":
			return "Czeka";
		case "sending":
			return `${percent}%`;
		case "ready":
		case "publishing":
		case "added":
			return "Gotowy";
		case "failed":
			return "Nie wgrał się";
		case "skipped":
			return "Już jest w puli";
		case "rejected":
			return REASONS[reason!];
	}
}

const isBad = ({ state }: UploadItem) => state === "failed" || state === "rejected";

/** The panel's list of footballers, and what fetches it again. */
export type Listing = {
	list: Fresh<FootballerList>;
	onRetry: () => void;
	onRefresh: () => void;
	onAnew: () => void;
};

export function SendClips({
	upload,
	listing,
	onRefused,
	onChangeRecipient,
	onSeeClips,
}: {
	upload: Upload;
	listing: Listing;
	/** Leaves the screen on 401 or 403, and then answers true. */
	onRefused: (result: ApiResult<unknown>) => boolean;
	onChangeRecipient: () => void;
	onSeeClips: (footballer: Footballer) => void;
}) {
	if (!upload.recipient) {
		return <Recipients {...listing} onRefused={onRefused} onChoose={upload.choose} />;
	}
	if (upload.done) {
		return <Sent upload={upload} footballer={upload.recipient} onSeeClips={onSeeClips} />;
	}
	return (
		<Files upload={upload} footballer={upload.recipient} onChangeRecipient={onChangeRecipient} />
	);
}

/** On a wide screen the bar's path says it. */
const Title = () => <h1 className="text-xl font-semibold tracking-tight md:hidden">Wyślij klipy</h1>;

function Person({ footballer, size }: { footballer: Footballer; size: "size-10" | "size-11" }) {
	return (
		<>
			<span
				aria-hidden
				className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-medium`}
			>
				{initials(footballer.name)}
			</span>
			<span className="flex min-w-0 flex-1 flex-col gap-0.5">
				<span className="truncate text-sm font-medium">{footballer.name}</span>
				<span className="truncate text-sm text-muted-foreground">{footballer.email}</span>
			</span>
		</>
	);
}

function Recipients({
	list,
	onRetry,
	onRefresh,
	onAnew,
	onRefused,
	onChoose,
}: Listing & {
	onRefused: (result: ApiResult<unknown>) => boolean;
	onChoose: (footballer: Footballer) => void;
}) {
	const [adding, setAdding] = useState(false);
	const [password, setPassword] = useState<Credentials | null>(null);
	// Alphabetical, as the server gives them; accounts that are no footballer's are never offered.
	const footballers = list.kind === "loaded" ? list.data.footballers : null;

	return (
		<>
			<Title />
			<p className="text-sm text-muted-foreground">Do kogo trafią?</p>

			{list.kind === "loading" && <p className="text-muted-foreground">Ładowanie…</p>}
			{list.kind === "failed" && (
				<div className="flex flex-col items-start gap-3">
					<p role="alert">Nie udało się pobrać listy piłkarzy.</p>
					<Button variant="outline" className="h-11" onClick={onRetry}>
						Spróbuj ponownie
					</Button>
				</div>
			)}
			{list.kind === "loaded" && list.stale && (
				<StaleNotice
					text="Nie udało się odświeżyć listy. To, co widać, może być nieaktualne."
					retrying={list.retrying}
					onRetry={onRetry}
				/>
			)}
			{footballers?.length === 0 && (
				<div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-4 text-center">
					<h2 className="text-lg font-semibold tracking-tight">Nie ma jeszcze piłkarzy</h2>
					<p className="text-sm text-pretty text-muted-foreground">
						Dodaj pierwszego, żeby wysłać mu klipy.
					</p>
					<Button className="mt-3.5 h-12 w-50" onClick={() => setAdding(true)}>
						Dodaj piłkarza
					</Button>
				</div>
			)}
			{footballers && footballers.length > 0 && (
				<ul className="-mx-4">
					{footballers.map((footballer) => (
						<li key={footballer.id}>
							<button
								type="button"
								onClick={() => onChoose(footballer)}
								className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left"
							>
								<Person footballer={footballer} size="size-11" />
								<ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
							</button>
						</li>
					))}
				</ul>
			)}

			{adding && (
				<AddFootballerDialog
					onRefused={onRefused}
					onClose={() => setAdding(false)}
					onCreated={({ footballer, password }) => {
						setAdding(false);
						setPassword({ email: footballer.email, password });
					}}
					// The list shows whether the account came to be.
					onUnclear={() => {
						setAdding(false);
						onAnew();
					}}
				/>
			)}
			{password && (
				<PasswordDialog
					credentials={password}
					onClose={() => {
						setPassword(null);
						onRefresh();
					}}
				/>
			)}
		</>
	);
}

function Files({
	upload,
	footballer,
	onChangeRecipient,
}: {
	upload: Upload;
	footballer: Footballer;
	onChangeRecipient: () => void;
}) {
	const inputId = useId();
	const { items, publishing, onTheWay, tooMany, incomplete } = upload;
	// Clips sent already have left the list.
	const listed = items.filter((item) => item.state !== "added");
	const ready = listed.filter((item) => item.state === "ready").length;
	const total = listed.filter(
		(item) => item.state !== "rejected" && item.state !== "skipped",
	).length;
	const label =
		onTheWay > 0
			? `Wgrywanie, gotowe ${ready} z ${total}`
			: publishing
				? "Wysyłanie…"
				: ready > 0
					? `Wyślij ${clipsText(ready)}`
					: "Wyślij";

	return (
		<>
			<Title />

			<div className="-mx-4 flex items-center gap-3 border-b px-4 pb-2">
				<Person footballer={footballer} size="size-10" />
				<button
					type="button"
					onClick={onChangeRecipient}
					disabled={publishing}
					className="min-h-11 px-1 text-sm font-medium text-muted-foreground disabled:opacity-50"
				>
					Zmień
				</button>
			</div>

			<div>
				<input
					id={inputId}
					type="file"
					accept=".mp4,video/mp4"
					multiple
					disabled={publishing}
					className="peer sr-only"
					onChange={(event) => {
						upload.add([...(event.target.files ?? [])]);
						// So that the same files can be picked again.
						event.target.value = "";
					}}
				/>
				<label
					htmlFor={inputId}
					className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-input peer-focus-visible:outline-2 peer-focus-visible:outline-foreground peer-disabled:opacity-50 ${listed.length > 0 ? "min-h-14" : "min-h-40 flex-col"}`}
				>
					<UploadIcon aria-hidden className="size-6" />
					<span className="text-sm font-medium">
						{listed.length > 0 ? "Dodaj więcej plików" : "Wybierz pliki"}
					</span>
					<span className="hidden text-sm text-muted-foreground md:block">albo upuść je tutaj</span>
				</label>
			</div>

			{tooMany !== null && (
				<p role="alert" className="text-sm text-destructive">
					Wybrano {tooMany} plików. Na liście może być najwyżej {MAX_FILES}. Nic nie dodano.
				</p>
			)}

			{listed.length > 0 && (
				<ul aria-label="Pliki" className="-mr-3 flex flex-col">
					{listed.map((item) => (
						<li key={item.id} className="flex items-center gap-1 py-1.5">
							<div className="flex min-w-0 flex-1 flex-col gap-1.5">
								<div className="flex justify-between gap-3 text-sm">
									<span className="truncate font-medium">{item.name}</span>
									<span
										className={`shrink-0 tabular-nums ${isBad(item) ? "text-destructive" : "text-muted-foreground"}`}
									>
										{stateText(item)}
									</span>
								</div>
								<div
									role="progressbar"
									aria-label={item.name}
									aria-valuemin={0}
									aria-valuemax={100}
									aria-valuenow={progress(item)}
									className="h-[3px] overflow-hidden rounded-full bg-muted"
								>
									<div
										className={`h-full transition-[width] duration-200 ${isBad(item) ? "bg-destructive" : "bg-foreground"}`}
										style={{ width: `${progress(item)}%` }}
									/>
								</div>
							</div>
							{item.state === "failed" && (
								<button
									type="button"
									aria-label={`Ponów ${item.name}`}
									disabled={publishing}
									onClick={() => upload.retry(item.id)}
									className="min-h-11 pl-3 text-sm font-medium disabled:opacity-50"
								>
									Ponów
								</button>
							)}
							<button
								type="button"
								aria-label={`Usuń plik ${item.name}`}
								disabled={publishing}
								onClick={() => upload.remove(item.id)}
								className="flex size-11 shrink-0 items-center justify-center text-muted-foreground disabled:opacity-50"
							>
								<X aria-hidden className="size-5" />
							</button>
						</li>
					))}
				</ul>
			)}

			{listed.length > 0 && (
				<div className="sticky bottom-0 -mx-4 mt-auto flex flex-col gap-2 border-t bg-background px-4 py-2">
					{incomplete && ready > 0 && !publishing && (
						<p role="alert" className="text-sm text-destructive">
							Nie wiemy, czy wszystkie klipy dotarły do piłkarza. Spróbuj ponownie.
						</p>
					)}
					<Button
						className="h-12 w-full"
						disabled={onTheWay > 0 || publishing || ready === 0}
						onClick={() => void upload.publish()}
					>
						{label}
					</Button>
				</div>
			)}
		</>
	);
}

/** How full the bar under a file is. */
function progress({ state, percent }: UploadItem) {
	if (state === "waiting" || state === "rejected") return 0;
	return state === "sending" || state === "failed" ? percent : 100;
}

function Sent({
	upload,
	footballer,
	onSeeClips,
}: {
	upload: Upload;
	footballer: Footballer;
	onSeeClips: (footballer: Footballer) => void;
}) {
	const sent = upload.items.filter((item) => item.state === "added");
	const missed = upload.items.filter(isBad).length;
	const plain = sent.filter((item) => item.noPicture).length;

	return (
		<div role="status" className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
			<div className="flex flex-col items-center gap-1.5">
				<CircleCheck aria-hidden className="size-11 text-saved" />
				<h1 className="sr-only md:hidden">Wyślij klipy</h1>
				<h2 className="mt-1.5 text-xl font-semibold tracking-tight">
					Wysłano {clipsText(sent.length)}
				</h2>
				<p className="text-sm text-pretty text-muted-foreground">
					{footballer.name} ma je już w swoich klipach.
				</p>
				{missed > 0 && <p className="text-sm text-destructive">Nie poszły pliki: {missed}.</p>}
				{plain > 0 && <p className="text-sm text-muted-foreground">Bez miniatury: {plain}.</p>}
			</div>
			<div className="flex w-full max-w-70 flex-col gap-1">
				<Button variant="secondary" className="h-12 w-full" onClick={() => onSeeClips(footballer)}>
					Zobacz klipy piłkarza
				</Button>
				<Button variant="ghost" className="h-12 w-full" onClick={() => upload.tidy()}>
					Wyślij kolejne
				</Button>
			</div>
		</div>
	);
}

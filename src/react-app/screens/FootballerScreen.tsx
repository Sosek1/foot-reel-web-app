import { Layout, type ScreenProps } from "./Layout";

export function FootballerScreen(props: ScreenProps) {
	return (
		<Layout {...props}>
			<h1 className="text-2xl font-semibold">Twoje klipy</h1>
			<p className="text-muted-foreground">
				Nie ma tu jeszcze klipów. Pojawią się, gdy nasz zespół je doda.
			</p>
		</Layout>
	);
}

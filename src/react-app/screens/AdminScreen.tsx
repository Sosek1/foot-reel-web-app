import { Layout, type ScreenProps } from "./Layout";

export function AdminScreen(props: ScreenProps) {
	return (
		<Layout {...props}>
			<h1 className="text-2xl font-semibold">Piłkarze</h1>
			<p className="text-muted-foreground">Ten ekran jest w przygotowaniu.</p>
		</Layout>
	);
}

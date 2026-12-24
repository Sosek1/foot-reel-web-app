import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

function App() {
	const [apiStatus, setApiStatus] = useState("checking");

	const checkApi = useCallback(() => {
		fetch("/api/health")
			.then((res) => {
				if (!res.ok) throw new Error(`HTTP ${res.status}`);
				return res.json() as Promise<{ status: string }>;
			})
			.then((data) => setApiStatus(data.status))
			.catch(() => setApiStatus("unreachable"));
	}, []);

	useEffect(checkApi, [checkApi]);

	return (
		<main className="flex min-h-screen flex-col items-center justify-center gap-2">
			<h1 className="text-3xl font-semibold">Foot Reel</h1>
			<p>API: {apiStatus}</p>
			<Button onClick={checkApi}>Check again</Button>
		</main>
	);
}

export default App;

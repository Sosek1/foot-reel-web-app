import { useEffect, useState } from "react";

function App() {
	const [apiStatus, setApiStatus] = useState("checking");

	useEffect(() => {
		fetch("/api/health")
			.then((res) => {
				if (!res.ok) throw new Error(`HTTP ${res.status}`);
				return res.json() as Promise<{ status: string }>;
			})
			.then((data) => setApiStatus(data.status))
			.catch(() => setApiStatus("unreachable"));
	}, []);

	return (
		<main className="flex min-h-screen flex-col items-center justify-center gap-2">
			<h1 className="text-3xl font-semibold">Foot Reel</h1>
			<p>API: {apiStatus}</p>
		</main>
	);
}

export default App;

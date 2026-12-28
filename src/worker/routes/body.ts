/** Anything but an object is treated as an empty one, which every check refuses. */
export async function bodyOf(request: Request): Promise<Record<string, unknown>> {
	const body: unknown = await request.json().catch(() => null);
	return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
}

/** Up to two first letters of a name, for the circle that stands for a person. */
export const initials = (name: string) =>
	name
		.split(/\s+/)
		.map((part) => part[0])
		.slice(0, 2)
		.join("")
		.toUpperCase();

/** Lower-case letters and digits without the look-alikes `0 o 1 l i`. */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
/** Bytes from here up would make the first characters more likely, so they are drawn again. */
const LIMIT = 256 - (256 % ALPHABET.length);

function character(): string {
	const [byte] = crypto.getRandomValues(new Uint8Array(1));
	return byte! < LIMIT ? ALPHABET[byte! % ALPHABET.length]! : character();
}

/** 12 characters in three groups, easy to retype on a phone. */
export function generatePassword(): string {
	const group = () => Array.from({ length: 4 }, character).join("");
	return [group(), group(), group()].join("-");
}

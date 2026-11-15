/**
 * SHA-256 of a file's exact bytes, as lowercase hex, computed in the browser. The file is
 * never parsed or uploaded, so a password-protected PDF needs no password. Needs a secure
 * context (https or localhost) for `crypto.subtle`; returns null where it is unavailable.
 */
export async function sha256HexOfFile(file: Blob): Promise<string | null> {
	const subtle = typeof globalThis.crypto === "object" ? globalThis.crypto.subtle : undefined
	if (!subtle) return null
	const digest = await subtle.digest("SHA-256", await file.arrayBuffer())
	return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("")
}

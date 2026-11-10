/** Browser/server shared ingest rules. No oRPC or Node-only dependencies. */
export const MAX_SIGNATURE_DATA_URL_LENGTH = 200_000
export const MAX_TYPED_SIGNATURE_LENGTH = 1_000

type ImageResult =
	| { ok: true; image: { mimeType: string; bytes: Uint8Array } }
	| { ok: false; reason: string }

/** Only the raster formats the PDF renderer actually supports are accepted. */
export function decodeSignatureImageValue(value: string): ImageResult {
	if (value.length > MAX_SIGNATURE_DATA_URL_LENGTH)
		return { ok: false, reason: "That signature image is too large" }
	if (!value.startsWith("data:image")) return { ok: false, reason: "Not an image data URL" }
	const comma = value.indexOf(",")
	if (comma < 0) return { ok: false, reason: "Invalid data URL format" }
	const header = value.slice(0, comma)
	const match = /^data:(image\/(?:png|jpeg|jpg));base64$/.exec(header)
	if (!match)
		return {
			ok: false,
			reason: "Unsupported image type or encoding; use a PNG or JPEG base64 data URL",
		}
	const base64 = value.slice(comma + 1)
	if (!base64) return { ok: false, reason: "Empty image data" }
	if (base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
		return { ok: false, reason: "Invalid base64 encoding" }
	}
	const binary = atob(base64)
	if (btoa(binary) !== base64) return { ok: false, reason: "Invalid base64 encoding" }
	const bytes = Uint8Array.from(binary, char => char.charCodeAt(0))
	const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte)
	const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
	const mimeType = match[1]!
	if (!(mimeType === "image/png" ? png : jpeg)) {
		return { ok: false, reason: "Signature image bytes do not match the declared PNG or JPEG type" }
	}
	return { ok: true, image: { mimeType, bytes } }
}

/** A safe error string, never containing the supplied ink. */
export function signatureValueProblem(type: string, value: string): string | null {
	if (type === "typed") {
		if (!value.trim() || value.length > MAX_TYPED_SIGNATURE_LENGTH)
			return "Typed signature must contain 1 to 1000 characters"
		if (/^\s*(?:data:|qsign-ink:)/i.test(value) || /[<>\u0000-\u001f\u007f-\u009f]/u.test(value)) {
			return "Typed signature must be plain text, not a data URL or markup"
		}
		return null
	}
	if (!["drawn", "uploaded", "default"].includes(type)) return "Unsupported signature type"
	const decoded = decodeSignatureImageValue(value)
	return decoded.ok ? null : decoded.reason
}

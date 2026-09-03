/**
 * Identify an image by its magic bytes and wrap it as a data URL.
 *
 * Two defects made a captured signature render as a black box in the notarial
 * book, and this module exists to prevent both.
 *
 * The signature was fetched through the SDK, which handed the body back as a
 * UTF-8-decoded string. Every byte that was not valid UTF-8 became U+FFFD, and
 * converting that string with latin1 masks each code point to its low byte —
 * `U+FFFD & 0xFF` is `0xFD`. In one real capture, 95.6% of all bytes above 0x7F
 * were exactly 0xFD: the ASCII `GIF89a` header survived, everything after it did
 * not, and macOS itself refused the file with "Cannot extract image".
 *
 * The result was then labelled `data:image/png` regardless of what it actually
 * was. DocuSign returns GIF for signature images, so even an intact capture
 * carried the wrong media type.
 *
 * Callers must fetch binary-safely (arrayBuffer, never a string) and pass the
 * bytes here, which refuses anything it cannot positively identify. A notarial
 * book showing a broken image is worse than one showing none: the first looks
 * like a signature that failed, the second is an honest absence.
 */

export type DetectedImageMime = "image/gif" | "image/png" | "image/jpeg"

const startsWith = (buf: Buffer, bytes: number[]): boolean =>
	buf.length >= bytes.length && bytes.every((b, i) => buf[i] === b)

/** Positively identify an image, or null when the bytes are not one we accept. */
export function detectImageMimeType(buf: Buffer): DetectedImageMime | null {
	if (!buf?.length) return null
	// GIF87a / GIF89a
	if (startsWith(buf, [0x47, 0x49, 0x46, 0x38])) return "image/gif"
	// PNG
	if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png"
	// JPEG
	if (startsWith(buf, [0xff, 0xd8, 0xff])) return "image/jpeg"
	return null
}

/**
 * Heuristic for the corruption described above, so a mangled capture is rejected
 * rather than written into the notarial book.
 *
 * Real image data is high-entropy; a single byte value dominating the non-ASCII
 * range means the payload went through a text decode. Genuine images do contain
 * runs of 0xFD, so the threshold is deliberately high.
 */
export function looksTextMangled(buf: Buffer): boolean {
	if (buf.length < 64) return false
	let high = 0
	let replacement = 0
	for (const byte of buf) {
		if (byte >= 0x80) {
			high++
			if (byte === 0xfd) replacement++
		}
	}
	if (high < 32) return false
	return replacement / high > 0.5
}

/**
 * Wrap image bytes as a data URL with their true media type.
 * Returns null when the bytes are unidentifiable or look text-mangled.
 */
export function toImageDataUrl(buf: Buffer | null | undefined): string | null {
	if (!buf?.length) return null
	const mime = detectImageMimeType(buf)
	if (!mime) return null
	if (looksTextMangled(buf)) return null
	return `data:${mime};base64,${buf.toString("base64")}`
}

/**
 * Whether a stored data URL still holds a usable image.
 *
 * Rows written before the transport was fixed carry a corrupted payload that no
 * renderer can draw. Checking the stored value lets those rows be re-captured
 * rather than left showing a broken image in the notarial book forever.
 */
export function isUsableImageDataUrl(value: string | null | undefined): boolean {
	const raw = value?.trim()
	if (!raw?.startsWith("data:")) return false
	const comma = raw.indexOf(",")
	if (comma < 0) return false
	if (!raw.slice(0, comma).includes(";base64")) return false
	const body = raw.slice(comma + 1)
	if (body.length < 32) return false
	let buf: Buffer
	try {
		buf = Buffer.from(body, "base64")
	} catch {
		return false
	}
	if (!detectImageMimeType(buf)) return false
	return !looksTextMangled(buf)
}

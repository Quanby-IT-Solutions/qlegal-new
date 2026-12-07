import type { MANUAL_ID_IMAGE_MIMES } from "@repo/contracts"

export type ManualIdImageMime = (typeof MANUAL_ID_IMAGE_MIMES)[number]

/**
 * What a manual government ID image really is, from its first bytes. JPEG, PNG and WebP only;
 * anything else (PDF, SVG, HEIC, a renamed file) is `null` whatever its name or claimed MIME.
 */
export function sniffManualIdImageMime(head: Uint8Array): ManualIdImageMime | null {
	if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
		return "image/jpeg"
	}
	if (
		head.length >= 8 &&
		head[0] === 0x89 &&
		head[1] === 0x50 &&
		head[2] === 0x4e &&
		head[3] === 0x47 &&
		head[4] === 0x0d &&
		head[5] === 0x0a &&
		head[6] === 0x1a &&
		head[7] === 0x0a
	) {
		return "image/png"
	}
	if (
		head.length >= 12 &&
		String.fromCharCode(head[0]!, head[1]!, head[2]!, head[3]!) === "RIFF" &&
		String.fromCharCode(head[8]!, head[9]!, head[10]!, head[11]!) === "WEBP"
	) {
		return "image/webp"
	}
	return null
}

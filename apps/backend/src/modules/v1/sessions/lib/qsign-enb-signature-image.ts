import type { SavedSignature } from "@repo/contracts"

import { typedSignatureSvgDataUrl } from "@/modules/v1/registry/lib/resolve-enp-digital-signature"

const MAX_ENB_SIGNATURE_DATA_URL_LENGTH = 600_000

/**
 * Convert a QSign ceremony / profile mark into an ENB-storable image data URL.
 * Drawn/uploaded marks stay as png/jpeg; typed names become SVG (HTML register +
 * `<img>` consumers). The monthly ENB PDF lists party signatures as text, so SVG
 * is enough for party ENB rows — same pattern as ENP typed digital signatures.
 */
export function qsignSignatureImageDataUrl(
	value: string,
	signatureType?: string | null
): string | null {
	const trimmed = value.trim()
	if (!trimmed) return null

	if (/^data:image\/(png|jpe?g);base64,/i.test(trimmed)) {
		return trimmed.length >= 32 && trimmed.length <= MAX_ENB_SIGNATURE_DATA_URL_LENGTH
			? trimmed
			: null
	}
	if (/^data:image\/svg\+xml/i.test(trimmed)) {
		return trimmed.length >= 32 && trimmed.length <= MAX_ENB_SIGNATURE_DATA_URL_LENGTH
			? trimmed
			: null
	}

	const treatAsTyped =
		signatureType === "typed" ||
		(signatureType == null &&
			!trimmed.startsWith("data:") &&
			!/^https?:\/\//i.test(trimmed) &&
			trimmed.length <= 200)
	if (!treatAsTyped || trimmed.length > 200) return null

	const svg = typedSignatureSvgDataUrl(trimmed)
	return svg.length <= MAX_ENB_SIGNATURE_DATA_URL_LENGTH ? svg : null
}

/** Prefer the saved QSign profile mark when it can be stored on an ENB row. */
export function savedQsignSignatureToImageData(signature: SavedSignature): string | null {
	return qsignSignatureImageDataUrl(signature.value, signature.signatureType)
}

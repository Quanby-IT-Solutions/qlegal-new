export type DoconchainSignatureMark = {
	type: string | null
	imageUrl: string | null
	imageDataUrl: string | null
	text: string | null
}

export type DoconchainSignatureAndInitial = {
	signature: DoconchainSignatureMark | null
	initial: DoconchainSignatureMark | null
}

function asRecord(value: unknown): Record<string, unknown> | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null
	return value as Record<string, unknown>
}

function pickString(obj: Record<string, unknown>, keys: string[]): string | null {
	for (const key of keys) {
		const v = obj[key]
		if (typeof v === "string" && v.trim()) return v.trim()
	}
	return null
}

function unwrapPayload(json: unknown): Record<string, unknown> | null {
	const root = asRecord(json)
	if (!root) return null
	for (const key of ["data", "result", "payload", "response"]) {
		const nested = asRecord(root[key])
		if (nested) return nested
	}
	return root
}

/**
 * Normalize a DocOnChain signature/initial mark object or bare string URL/base64.
 */
export function parseDoconchainSignatureMark(raw: unknown): DoconchainSignatureMark | null {
	if (raw == null) return null
	if (typeof raw === "string") {
		const v = raw.trim()
		if (!v) return null
		if (v.startsWith("data:image/")) {
			return { type: null, imageUrl: null, imageDataUrl: v, text: null }
		}
		if (v.startsWith("http://") || v.startsWith("https://")) {
			return { type: null, imageUrl: v, imageDataUrl: null, text: null }
		}
		// Likely raw base64 without data: prefix
		if (/^[A-Za-z0-9+/=\s]+$/.test(v) && v.length > 64) {
			return {
				type: null,
				imageUrl: null,
				imageDataUrl: `data:image/png;base64,${v.replace(/\s+/g, "")}`,
				text: null,
			}
		}
		return { type: "text", imageUrl: null, imageDataUrl: null, text: v }
	}

	const obj = asRecord(raw)
	if (!obj) return null

	const type = pickString(obj, ["type", "mark_type", "markType", "signature_type", "signatureType"])
	const text = pickString(obj, ["text", "value", "content", "typed_text", "typedText"])
	const imageUrl = pickString(obj, [
		"url",
		"image",
		"image_url",
		"imageUrl",
		"signature",
		"signature_url",
		"signatureUrl",
		"file_url",
		"fileUrl",
		"src",
	])
	let imageDataUrl = pickString(obj, [
		"image_data",
		"imageData",
		"image_data_url",
		"imageDataUrl",
		"data_url",
		"dataUrl",
		"base64",
		"base_64",
	])

	if (imageDataUrl && !imageDataUrl.startsWith("data:") && !imageDataUrl.startsWith("http")) {
		imageDataUrl = `data:image/png;base64,${imageDataUrl.replace(/\s+/g, "")}`
	}
	if (imageDataUrl?.startsWith("http")) {
		return {
			type,
			imageUrl: imageDataUrl,
			imageDataUrl: null,
			text,
		}
	}

	if (!imageUrl && !imageDataUrl && !text && !type) return null
	return { type, imageUrl, imageDataUrl, text }
}

export function parseDoconchainSignatureAndInitialResponse(
	json: unknown
): DoconchainSignatureAndInitial {
	const payload = unwrapPayload(json) ?? {}
	const signature =
		parseDoconchainSignatureMark(payload.signature) ??
		parseDoconchainSignatureMark(payload.Signature) ??
		parseDoconchainSignatureMark(payload.default_signature) ??
		parseDoconchainSignatureMark(payload.defaultSignature)
	const initial =
		parseDoconchainSignatureMark(payload.initial) ??
		parseDoconchainSignatureMark(payload.initials) ??
		parseDoconchainSignatureMark(payload.Initial) ??
		parseDoconchainSignatureMark(payload.default_initial) ??
		parseDoconchainSignatureMark(payload.defaultInitial)

	return { signature, initial }
}

export function markHasRenderableImage(mark: DoconchainSignatureMark | null | undefined): boolean {
	if (!mark) return false
	return Boolean(mark.imageDataUrl?.startsWith("data:image/") || mark.imageUrl?.startsWith("http"))
}

export function markHasRenderableContent(
	mark: DoconchainSignatureMark | null | undefined
): boolean {
	if (!mark) return false
	return markHasRenderableImage(mark) || Boolean(mark.text?.trim())
}

/**
 * Typed DocOnChain signatures have no bitmap — render as SVG so ENB / previews can store a data URL.
 */
export function textMarkToSvgDataUrl(text: string): string | null {
	const value = text.trim()
	if (!value || value.length > 200) return null
	const escaped = value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
	const fontSize = value.length > 24 ? 40 : value.length > 12 ? 52 : 64
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="200">` +
		`<rect width="100%" height="100%" fill="white"/>` +
		`<text x="36" y="120" font-family="Georgia, 'Times New Roman', serif" ` +
		`font-size="${fontSize}" font-style="italic" fill="#111">${escaped}</text>` +
		`</svg>`
	return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`
}

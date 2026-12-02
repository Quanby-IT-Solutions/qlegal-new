/**
 * Official "ENP Digital Signature" for the notarial register and monthly book.
 *
 * The ledger image on the ENP profile is the source of truth when present. When the
 * ENP has not saved one yet, the owner's profile saved signature is used so exports
 * still show that mark. This never writes either store, and never looks up another
 * user's saved signature.
 */
export type EnpProfileSavedSignature = {
	type: "drawn" | "typed" | "uploaded"
	value: string
}

export type EnpDigitalSignatureSource = "ledger" | "profile"

export type ResolvedEnpDigitalSignature = {
	source: EnpDigitalSignatureSource
	imageDataUrl: string
	typedText: string | null
}

export type EnpDigitalSignatureDto = {
	imageData: string | null
	updatedAt: string | null
	profileImageData: string | null
	resolvedImageData: string | null
	resolvedSource: EnpDigitalSignatureSource | null
}

export function isUsableSignatureImageData(value: string | null | undefined): value is string {
	return (
		typeof value === "string" &&
		value.startsWith("data:image/") &&
		value.length > "data:image/".length
	)
}

function escapeXml(text: string): string {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&apos;")
}

/** SVG data URL for typed names in HTML register exports (pdf-lib cannot embed SVG). */
export function typedSignatureSvgDataUrl(text: string): string {
	const name = text.trim()
	const fontSize = name.length > 28 ? 36 : name.length > 18 ? 44 : 54
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="360" viewBox="0 0 1200 360">` +
		`<rect width="100%" height="100%" fill="#ffffff"/>` +
		`<text x="600" y="210" text-anchor="middle" ` +
		`font-family="Times New Roman, Times, Georgia, serif" font-style="italic" ` +
		`font-size="${fontSize}" fill="#111111">${escapeXml(name)}</text></svg>`
	return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export function exportPartsFromSavedSignature(saved: EnpProfileSavedSignature | null | undefined): {
	imageDataUrl: string | null
	typedText: string | null
} {
	if (!saved?.value.trim()) return { imageDataUrl: null, typedText: null }
	const value = saved.value.trim()
	if (isUsableSignatureImageData(value)) {
		return { imageDataUrl: value, typedText: null }
	}
	if (saved.type === "typed") {
		return { imageDataUrl: typedSignatureSvgDataUrl(value), typedText: value }
	}
	return { imageDataUrl: null, typedText: null }
}

export function resolveEnpDigitalSignature(input: {
	ledgerImageData: string | null | undefined
	profile: EnpProfileSavedSignature | null | undefined
}): ResolvedEnpDigitalSignature | null {
	if (isUsableSignatureImageData(input.ledgerImageData)) {
		return { source: "ledger", imageDataUrl: input.ledgerImageData, typedText: null }
	}
	const profile = exportPartsFromSavedSignature(input.profile)
	if (profile.imageDataUrl) {
		return {
			source: "profile",
			imageDataUrl: profile.imageDataUrl,
			typedText: profile.typedText,
		}
	}
	return null
}

export function toEnpLedgerSignatureDto(input: {
	ledgerImageData: string | null | undefined
	ledgerUpdatedAt: Date | string | null | undefined
	profile: EnpProfileSavedSignature | null | undefined
}): EnpDigitalSignatureDto {
	const resolved = resolveEnpDigitalSignature(input)
	const profile = exportPartsFromSavedSignature(input.profile)
	const updatedAt =
		input.ledgerUpdatedAt instanceof Date
			? input.ledgerUpdatedAt.toISOString()
			: (input.ledgerUpdatedAt ?? null)
	return {
		imageData: isUsableSignatureImageData(input.ledgerImageData) ? input.ledgerImageData : null,
		updatedAt,
		profileImageData: profile.imageDataUrl,
		resolvedImageData: resolved?.imageDataUrl ?? null,
		resolvedSource: resolved?.source ?? null,
	}
}

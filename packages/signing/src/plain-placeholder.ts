import * as placeholderModule from "@signpdf/placeholder-plain"

export type PlaceholderOptions = {
	pdfBuffer: Buffer
	reason?: string
	contactInfo?: string
	name?: string
	location?: string
	/** Written into the signature dictionary as `/M`. */
	signingTime?: Date
	signatureLength?: number
	subFilter?: string
}

/**
 * The plain placeholder, which appends a TRUE incremental update.
 *
 * This matters more than it looks. The pdf-lib variant works through pdf-lib's
 * object model and therefore re-serializes the whole file, which would
 * invalidate any signature already on it — fatal for a multi-signer document,
 * where signer two must not break signer one. `plainAddPlaceholder` instead
 * appends to the existing bytes and leaves every earlier revision intact.
 *
 * Its one requirement is a classic cross-reference table, which is why
 * {@link sanitizePdfForSigning} re-saves the document without object streams
 * before the placeholder is added.
 */
export function resolvePlaceholder(): (options: PlaceholderOptions) => Buffer {
	type Holder = { plainAddPlaceholder?: (options: PlaceholderOptions) => Buffer }
	const candidates = [
		placeholderModule as unknown as Holder,
		(placeholderModule as unknown as { default?: Holder }).default,
	]
	for (const candidate of candidates) {
		if (candidate && typeof candidate.plainAddPlaceholder === "function") {
			return candidate.plainAddPlaceholder
		}
	}
	throw new Error("@signpdf/placeholder-plain did not expose plainAddPlaceholder")
}

import * as placeholderModule from "@signpdf/placeholder-plain"

import { correctNewestTrailerSize } from "./encrypted-placeholder.js"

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
 *
 * The returned function also corrects the new trailer's `/Size`: on a second signature
 * the stock placeholder declares one object more than the file has (qpdf --check warns
 * "reported number of objects ... is not one plus the highest object number"). The fix
 * runs before the signature is computed and only touches the trailer after the last
 * object, so offsets and byte ranges are unchanged.
 */
export function resolvePlaceholder(): (options: PlaceholderOptions) => Buffer {
	type Holder = { plainAddPlaceholder?: (options: PlaceholderOptions) => Buffer }
	const candidates = [
		placeholderModule as unknown as Holder,
		(placeholderModule as unknown as { default?: Holder }).default,
	]
	for (const candidate of candidates) {
		const add = candidate?.plainAddPlaceholder
		if (typeof add === "function") {
			return options => correctNewestTrailerSize(add(options))
		}
	}
	throw new Error("@signpdf/placeholder-plain did not expose plainAddPlaceholder")
}

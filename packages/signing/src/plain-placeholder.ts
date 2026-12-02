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

const FILE_ID = /\/ID\s*(\[\s*<[0-9A-Fa-f]*>\s*<[0-9A-Fa-f]*>\s*\])/
const MAX_REVISIONS = 64

/** The trailer dictionary that follows the classic xref section at `xrefOffset`. */
function trailerAfter(
	text: string,
	xrefOffset: number
): { bodyStart: number; body: string } | null {
	const keyword = text.indexOf("trailer", xrefOffset)
	if (keyword < 0) return null
	const open = text.indexOf("<<", keyword)
	const end = text.indexOf("startxref", open)
	if (open < 0 || end < 0) return null
	return { bodyStart: open + 2, body: text.slice(open + 2, end) }
}

/**
 * Copies the file identifier into the trailer the plain placeholder just wrote (PDF/A only).
 *
 * `@signpdf/placeholder-plain` writes `/Size`, `/Root`, `/Info` and `/Prev`, but no `/ID`.
 * PDF/A-2 (ISO 19005-2, 6.1.3) requires `/ID` in the file trailer, which for an incrementally
 * updated file is the newest one. The identifier is taken from the nearest earlier revision by
 * following `/Prev`, and inserted at the start of the newest trailer dictionary. The trailer
 * sits after the cross-reference section, so no object offset moves; this runs before the
 * signature is computed, so the byte range is measured over the final bytes.
 *
 * Returns the input unchanged when the newest trailer already has an `/ID`, when no earlier
 * revision carries one, or when the layout is not a classic cross-reference table.
 */
export function copyPreviousTrailerId(pdf: Buffer): Buffer {
	try {
		const text = pdf.toString("latin1")
		const startxref = [...text.matchAll(/startxref\s+(\d+)/g)].pop()
		if (!startxref?.[1]) return pdf
		const newest = trailerAfter(text, Number(startxref[1]))
		if (!newest || /\/ID\b/.test(newest.body)) return pdf

		let current = newest
		for (let hop = 0; hop < MAX_REVISIONS; hop++) {
			const prev = /\/Prev\s+(\d+)/.exec(current.body)
			if (!prev?.[1]) return pdf
			const earlier = trailerAfter(text, Number(prev[1]))
			if (!earlier) return pdf
			const id = FILE_ID.exec(earlier.body)?.[1]
			if (id) {
				return Buffer.concat([
					pdf.subarray(0, newest.bodyStart),
					Buffer.from(`\n/ID ${id}`, "latin1"),
					pdf.subarray(newest.bodyStart),
				])
			}
			current = earlier
		}
		return pdf
	} catch {
		return pdf
	}
}

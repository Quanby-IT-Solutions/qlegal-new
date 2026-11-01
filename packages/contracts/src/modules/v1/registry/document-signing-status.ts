/** Status printed when the document was pre-signed before the session. */
export const NOTARIAL_BOOK_PRE_SIGNED = "Pre-signed"
/** Status printed when the document is signed during the notarization session. */
export const NOTARIAL_BOOK_FOR_SIGNATURE = "For Signature"
export const NOTARIAL_BOOK_SIGNING_DATE_MISSING = "date not recorded"
export const NOTARIAL_BOOK_SIGNING_PLACE_MISSING = "place not recorded"

type PreSignedFact = { signedAt: string | null; signedLocation: string | null }

/** Calendar date from the upload form, without shifting a date-only value across time zones. */
function formatSigningDate(value: string): string {
	const trimmed = value.trim()
	const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed)
	if (!dateOnly) return trimmed
	const date = new Date(Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])))
	if (Number.isNaN(date.getTime())) return trimmed
	return date.toLocaleDateString("en-GB", {
		day: "2-digit",
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	})
}

/**
 * DOCUMENT TITLE OR DESCRIPTION column of the notarial book (BUG-022, BUG-024).
 *
 * The first line is exactly one status, from the signing mode chosen at upload:
 * "Pre-signed" or "For Signature" (also when no mode was stored).
 * A pre-signed entry adds one "Signed <date>, <place>" line per distinct date/place captured at
 * upload. A missing part reads "date not recorded" or "place not recorded"; with no facts at all
 * the line reads "Signed date not recorded, place not recorded". For Signature never adds lines.
 */
export function notarialBookDocumentStatusLines(act: {
	signingMode?: string | null
	preSignedFacts?: readonly PreSignedFact[] | null
}): string[] {
	if (act.signingMode !== "pre_signed") return [NOTARIAL_BOOK_FOR_SIGNATURE]
	const facts = act.preSignedFacts?.length
		? act.preSignedFacts
		: [{ signedAt: null, signedLocation: null }]
	const details = facts.map(fact => {
		const date = fact.signedAt?.trim()
			? formatSigningDate(fact.signedAt)
			: NOTARIAL_BOOK_SIGNING_DATE_MISSING
		const place = fact.signedLocation?.trim() || NOTARIAL_BOOK_SIGNING_PLACE_MISSING
		return `Signed ${date}, ${place}`
	})
	return [NOTARIAL_BOOK_PRE_SIGNED, ...new Set(details)]
}

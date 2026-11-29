/**
 * RON-152: whether an ENB record can be copied for a Certified True Copy, checked before the
 * principal fills, uploads and e-signs anything. Same rules as the server-made source copy.
 * (Session-not-ended and void records are refused earlier by resolveCtcSourceRecord.)
 */

export type CtcIneligibleReason = "no_quicksign_record" | "pdf_unavailable" | "pdf_encrypted"

export type CtcEligibility = { eligible: true } | { eligible: false; reason: CtcIneligibleReason }

export const CTC_INELIGIBLE_MESSAGES: Record<CtcIneligibleReason, string> = {
	no_quicksign_record:
		"A Certified True Copy can't be requested online for this record: it was not sealed on QSign. Contact your notary.",
	pdf_unavailable:
		"The notarized PDF of this record is not available yet. Try again later or contact your notary.",
	pdf_encrypted:
		"This record's notarized PDF is password-protected and cannot be copied online. Contact your notary.",
}

export function ctcEligibilityOf(args: {
	quicksignProjectId: string | null | undefined
	bytes: Uint8Array | Buffer | null | undefined
	looksEncrypted: (bytes: Uint8Array | Buffer) => boolean
}): CtcEligibility {
	if (!args.quicksignProjectId) return { eligible: false, reason: "no_quicksign_record" }
	if (!args.bytes?.length) return { eligible: false, reason: "pdf_unavailable" }
	if (args.looksEncrypted(args.bytes)) return { eligible: false, reason: "pdf_encrypted" }
	return { eligible: true }
}

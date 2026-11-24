/**
 * RON-129 — the Certification of True Copy page of a Certified True Copy.
 *
 * The page carries the official wording, the original ENB entry number, the original notarization
 * date, the certification date and the CTC request reference. The ENP signature, seal and
 * commission number come from the standard notary block.
 */

/**
 * TODO(RON-129, BLOCKS MERGE): replace with the official wording once supplied. Until then the
 * interim sentence below prints, and RON-129 must not be merged to dev or staging.
 */
export const CTC_INTERIM_CLAUSE_TEXT =
	"I HEREBY CERTIFY that the foregoing electronic document is a true, exact, complete and unaltered copy of the electronically notarized document recorded in my Electronic Notarial Book, issued upon the request of the person named below."

export type CtcCertificateContext = {
	originalEntryNo: string
	originalNotarizedOn: string
	certifiedOn: string
	referenceNo: string
	requester: { userId: string; name: string; email: string }
}

const MANILA_DATE = new Intl.DateTimeFormat("en-US", {
	timeZone: "Asia/Manila",
	month: "long",
	day: "numeric",
	year: "numeric",
})

export function ctcCertificateDate(date: Date): string {
	return MANILA_DATE.format(date)
}

/** Official wording (or the interim sentence) followed by the record details. */
export function buildCtcCertificateClause(
	officialText: string | null,
	ctc: Pick<
		CtcCertificateContext,
		"originalEntryNo" | "originalNotarizedOn" | "certifiedOn" | "referenceNo"
	>
): string {
	const wording = officialText?.trim() || CTC_INTERIM_CLAUSE_TEXT
	return [
		wording,
		`ENB Entry No. of the original: ${ctc.originalEntryNo || "—"}. Date of original notarization: ${
			ctc.originalNotarizedOn || "—"
		}. Date of certification: ${ctc.certifiedOn}. Request Reference No.: ${ctc.referenceNo}.`,
	].join(" ")
}

/**
 * RON-129 — the Certification of True Copy page of a Certified True Copy.
 *
 * The page carries the official wording, the original ENB entry number, the original notarization
 * date, the certification date and the CTC request reference. The ENP signature, seal and
 * commission number come from the standard notary block.
 */

/**
 * TODO(RON-129): TEMPORARY WORDING. Approved for use until the official Certification of True
 * Copy wording is supplied; replace this text then. It follows the copy-certification act of the
 * 2004 Rules on Notarial Practice (A.M. No. 02-8-13-SC: present the document, copy it, compare
 * the copy with it, and find the copy accurate and complete) as applied to electronic records by
 * the Rules on Electronic Notarization (A.M. No. 24-10-14-SC). The record details (original ENB
 * entry no., original notarization date, certification date and request reference) are appended
 * by {@link buildCtcCertificateClause}, so the wording must not repeat them.
 */
export const CTC_INTERIM_CLAUSE_TEXT =
	"I, the undersigned Electronic Notary Public, HEREBY CERTIFY that, upon request, I reproduced the attached copy from the original electronically notarized document recorded in my Electronic Notarial Book, compared the copy with that original, and found it to be a true, accurate and complete copy of the original, without alteration. This certification is issued in accordance with the Rules on Electronic Notarization (A.M. No. 24-10-14-SC) and the 2004 Rules on Notarial Practice (A.M. No. 02-8-13-SC), and does not certify the truth of the contents of the original document."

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

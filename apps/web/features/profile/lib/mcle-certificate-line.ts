/**
 * The MCLE line as the notarial certificate will print it.
 *
 * DocOnChain composes the footer from `MCLE_no` and `MCLE_no_date_valid`, which is why the
 * choice between Newly Admitted and Practicing changes what the ENP is asked for:
 *
 * - Newly Admitted → `Newly Admitted | <date of admission>`
 * - Practicing     → `<MCLE compliance no.> | <date of MCLE compliance>`
 *
 * Shown live under the choice so the ENP reads their own values rather than a description
 * of them — the difference between "Certificate shows: MCLE Compliance No. | Date of MCLE
 * compliance" and "Certificate shows: VIII-0012345 | 04/14/2025", which is the one they can
 * check for typos.
 */
export type McleLineInput = {
	status: "" | "newly_admitted" | "practicing"
	/** MCLE compliance no., ignored when newly admitted. */
	number: string
	/** `YYYY-MM-DD` from the date picker. */
	date: string
}

/** `MM/DD/YYYY`, matching `formatDcPtrOrMcleDate` on the seal. */
export function formatMcleCertificateDate(ymd: string): string {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim())
	if (!match) return ""
	const [, year, month, day] = match
	return `${month}/${day}/${year}`
}

export function mcleCertificateLine(input: McleLineInput): string | null {
	if (input.status === "") return null

	const date = formatMcleCertificateDate(input.date)
	if (input.status === "newly_admitted") {
		// The placeholders keep the shape readable before the ENP has filled anything in.
		return `Newly Admitted | ${date || "Date of admission"}`
	}

	const number = input.number.trim().toUpperCase()
	return `${number || "MCLE Compliance No."} | ${date || "Date of MCLE compliance"}`
}

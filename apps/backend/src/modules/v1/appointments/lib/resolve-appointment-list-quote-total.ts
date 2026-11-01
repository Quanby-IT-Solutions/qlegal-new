/**
 * Amount shown on appointment list / client Transactions.
 * Prefer staged appointment document fees; fall back to the linked review quote fee
 * (file-less consultations store the fee on the review row only).
 */
export function resolveAppointmentListQuoteTotalPhp(input: {
	docsFeePhp: number
	reviewQuoteFeePhp: number
}): number {
	const docs = Math.max(0, Math.floor(input.docsFeePhp || 0))
	if (docs > 0) return docs
	return Math.max(0, Math.floor(input.reviewQuoteFeePhp || 0))
}

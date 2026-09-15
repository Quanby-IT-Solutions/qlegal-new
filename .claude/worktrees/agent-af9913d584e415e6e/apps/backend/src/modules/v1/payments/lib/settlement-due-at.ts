/** Philippine business days (Mon–Fri); public holidays not included yet. */
export function computeSettlementDueAt(paidAt: Date, businessDays = 3): Date {
	const result = new Date(paidAt.getTime())
	let added = 0
	while (added < businessDays) {
		result.setDate(result.getDate() + 1)
		const day = result.getDay()
		if (day !== 0 && day !== 6) added += 1
	}
	return result
}

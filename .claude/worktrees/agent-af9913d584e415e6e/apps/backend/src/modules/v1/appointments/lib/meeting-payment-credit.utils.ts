export function meetingPaymentCreditCoversQuote(
	creditAmountPhp: number,
	quoteTotalPhp: number
): boolean {
	return creditAmountPhp >= quoteTotalPhp && quoteTotalPhp > 0
}

/** Expected online charge after QLegal Wallet has already been applied to this quote. */
export function expectedMeetingChargePhp(quoteTotalPhp: number, walletAppliedPhp: number): number {
	return Math.max(0, Math.floor(quoteTotalPhp) - Math.max(0, Math.floor(walletAppliedPhp)))
}

/**
 * True when an in-flight checkout amount no longer matches what the client must pay
 * (e.g. document fees changed). Wallet partial apply is NOT stale when intent = remaining due.
 */
export function isMeetingCheckoutAmountStale(input: {
	paid: boolean
	intentAmountPhp: number | null
	expectedChargePhp: number
	intentStatus: string | null | undefined
}): boolean {
	if (input.paid) return false
	if (input.intentAmountPhp === null) return false
	if (input.intentStatus !== "pending" && input.intentStatus !== "processing") return false
	return input.intentAmountPhp !== input.expectedChargePhp
}

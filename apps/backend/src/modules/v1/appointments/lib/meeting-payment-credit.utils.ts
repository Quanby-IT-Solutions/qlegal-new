export function meetingPaymentCreditCoversQuote(
	creditAmountPhp: number,
	quoteTotalPhp: number
): boolean {
	return creditAmountPhp >= quoteTotalPhp && quoteTotalPhp > 0
}

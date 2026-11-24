import type { MeetingPaymentStatus } from "@repo/contracts"

/**
 * ENP needs the Payment tab while an extension is unpaid or waiting on cash/external
 * confirmation (including cash/billed Record ₱50).
 */
export function enpReviewsDirectExtensionPayment(
	isEnp: boolean,
	status: MeetingPaymentStatus | undefined
): boolean {
	if (!isEnp || !status) return false
	return (status.extensionFeeOwedPhp ?? 0) > 0 || status.extensionPaymentPending === true
}

/** Client Payment tab while the base quote is paid but the extra ₱50 is still due. */
export function clientPaysRenExtension(
	isClient: boolean,
	status: MeetingPaymentStatus | undefined
): boolean {
	if (!isClient || !status?.required) return false
	return (status.extensionFeeOwedPhp ?? 0) > 0 || status.extensionPaymentPending === true
}

import type { MeetingPaymentStatus } from "@repo/contracts"

/**
 * The notary's "Confirm ₱50 received" lives in the Payment tab, so the notary needs that tab
 * while a client is paying a REN extension directly (cash or external).
 */
export function enpReviewsDirectExtensionPayment(
	isEnp: boolean,
	status: MeetingPaymentStatus | undefined
): boolean {
	if (!isEnp || !status) return false
	const owed = (status.extensionFeeOwedPhp ?? 0) > 0 || status.extensionPaymentPending === true
	if (!owed) return false
	const provider = status.paymentProvider
	if (provider === "cash") return true
	return provider === "external" && Boolean(status.externalPayment)
}

/** Client Payment tab while the base quote is paid but the extra ₱50 is still due. */
export function clientPaysRenExtension(
	isClient: boolean,
	status: MeetingPaymentStatus | undefined
): boolean {
	if (!isClient || !status?.required) return false
	return (status.extensionFeeOwedPhp ?? 0) > 0 || status.extensionPaymentPending === true
}

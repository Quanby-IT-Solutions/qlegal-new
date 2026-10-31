import type { MeetingPaymentStatus } from "@repo/contracts"

/**
 * The notary's "Confirm ₱50 received" lives in the Payment tab, so the notary needs that tab
 * while a client is paying a REN extension directly. Other notary payment views stay in Docs.
 */
export function enpReviewsDirectExtensionPayment(
	isEnp: boolean,
	status: MeetingPaymentStatus | undefined
): boolean {
	return (
		isEnp &&
		status?.extensionPaymentPending === true &&
		status.paymentProvider === "external" &&
		Boolean(status.externalPayment)
	)
}

/** Shown after the ENP rejects a cash choice for extra meeting time. */
export const EXTENSION_CASH_REJECTED_NOTICE =
	"Your notary couldn't accept cash. Please choose another payment method."

export function clientShouldSeeExtensionCashRejectedNotice(status: {
	extensionCashRejected?: boolean
	extensionPaymentPending?: boolean
	extensionFeeOwedPhp?: number | null
}): boolean {
	if (status.extensionCashRejected !== true) return false
	return status.extensionPaymentPending === true || (status.extensionFeeOwedPhp ?? 0) > 0
}

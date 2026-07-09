/** List / documents poll while an online TLPE payment is still pending. */
export const TLPE_UNPAID_LIST_POLL_MS = 5_000

/** Payment status poll when checkout URL or QR is active (status reads are non-blocking). */
export const TLPE_UNPAID_CHECKOUT_POLL_MS = 5_000

/** Payment status poll before checkout has been started. */
export const TLPE_UNPAID_DEFAULT_POLL_MS = 8_000

type TlpePaymentPollStatus = {
	paid?: boolean
	checkoutUrl?: string | null
	qrCode?: string | null
	required?: boolean
	remoteSyncPending?: boolean
}

export function unpaidTlpePaymentPollMs(data: TlpePaymentPollStatus | undefined): number | false {
	if (!data || data.paid) return false
	if (data.required === false) return false
	if (data.remoteSyncPending) return 5_000
	const hasActiveCheckout = Boolean(data.checkoutUrl?.trim() || data.qrCode?.trim())
	return hasActiveCheckout ? 5_000 : TLPE_UNPAID_DEFAULT_POLL_MS
}

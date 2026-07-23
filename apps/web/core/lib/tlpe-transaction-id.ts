const TLPE_CHECKOUT_STORAGE_PREFIX = "qlegal:tlpe-checkout:"

/** Parse TLPE gateway id from hosted checkout or status URLs. */
export function extractTlpeTransactionIdFromHostedUrl(
	url: string | null | undefined
): string | null {
	const raw = url?.trim()
	if (!raw) return null
	try {
		const parsed = new URL(raw)
		const fromQuery =
			parsed.searchParams.get("id")?.trim() ||
			parsed.searchParams.get("transaction_id")?.trim() ||
			parsed.searchParams.get("transactionId")?.trim() ||
			parsed.searchParams.get("txnid")?.trim() ||
			parsed.searchParams.get("payment_reference")?.trim() ||
			parsed.searchParams.get("paymentReference")?.trim()
		if (fromQuery) return fromQuery

		const pathMatch =
			parsed.pathname.match(/\/transaction\/([^/]+)/i) ||
			parsed.pathname.match(/\/checkout\/([^/]+)/i) ||
			parsed.pathname.match(/\/pay\/([^/]+)/i)
		return pathMatch?.[1]?.trim() || null
	} catch {
		return null
	}
}

export function readTlpeTransactionIdFromReturnUrl(search: string): string | undefined {
	const params = new URLSearchParams(search)
	return (
		params.get("transaction_id")?.trim() ||
		params.get("transactionId")?.trim() ||
		params.get("id")?.trim() ||
		params.get("txnid")?.trim() ||
		params.get("payment_reference")?.trim() ||
		undefined
	)
}

export function storeTlpeCheckoutTransactionId(
	appointmentId: string,
	checkoutUrl: string | null | undefined
): void {
	if (typeof window === "undefined") return
	const transactionId = extractTlpeTransactionIdFromHostedUrl(checkoutUrl)
	if (!transactionId) return
	sessionStorage.setItem(`${TLPE_CHECKOUT_STORAGE_PREFIX}${appointmentId}`, transactionId)
}

export function readStoredTlpeCheckoutTransactionId(appointmentId: string): string | undefined {
	if (typeof window === "undefined") return undefined
	return (
		sessionStorage.getItem(`${TLPE_CHECKOUT_STORAGE_PREFIX}${appointmentId}`)?.trim() || undefined
	)
}

export function clearStoredTlpeCheckoutTransactionId(appointmentId: string): void {
	if (typeof window === "undefined") return
	sessionStorage.removeItem(`${TLPE_CHECKOUT_STORAGE_PREFIX}${appointmentId}`)
}

export function resolveTlpeTransactionIdForAppointment(
	appointmentId: string,
	search = typeof window !== "undefined" ? window.location.search : ""
): string | undefined {
	return (
		readTlpeTransactionIdFromReturnUrl(search) ||
		readStoredTlpeCheckoutTransactionId(appointmentId) ||
		undefined
	)
}

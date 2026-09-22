import { tlpePaymentReturnBaseUrl } from "@/config/env.config"

function appUrlWithPath(pathWithQuery: string): string {
	const path = pathWithQuery.startsWith("/") ? pathWithQuery : `/${pathWithQuery}`
	return `${tlpePaymentReturnBaseUrl()}${path}`
}

/** AltPayNet redirect after ENB inspect/copy access fee checkout. */
export function tlpeEnbAccessPaymentCallbackUrl(requestId: string): string {
	const params = new URLSearchParams({ payment: "return", requestId })
	return appUrlWithPath(`/enb-access?${params.toString()}`)
}

/** AltPayNet redirect after meeting session fee checkout. */
export function tlpeMeetingPaymentCallbackUrl(appointmentId: string): string {
	const params = new URLSearchParams({ payment: "return" })
	return appUrlWithPath(
		`/appointments/${encodeURIComponent(appointmentId)}/meeting?${params.toString()}`
	)
}

/** AltPayNet redirect after booking quote session fee checkout (pre-meeting). */
export function tlpeBookingQuotePaymentCallbackUrl(appointmentId: string): string {
	const params = new URLSearchParams({ payment: "return", appointmentId })
	return appUrlWithPath(`/book-appointments?${params.toString()}`)
}

/** AltPayNet redirect after certified true copy fee checkout. */
export function tlpeSignedCtcPaymentCallbackUrl(requestId: string): string {
	const params = new URLSearchParams({ payment: "return", requestId })
	return appUrlWithPath(`/signed?${params.toString()}`)
}

/** AltPayNet redirect after document upload-limit upgrade checkout. */
export function tlpeDocumentUploadLimitCallbackUrl(paymentIntentId: string): string {
	const params = new URLSearchParams({
		payment: "return",
		paymentIntentId,
		uploadLimit: "1",
	})
	return appUrlWithPath(`/upload-document?${params.toString()}`)
}

/** AltPayNet redirect after client peso wallet top-up checkout. */
export function tlpeWalletTopUpCallbackUrl(paymentIntentId: string): string {
	const params = new URLSearchParams({ payment: "return", paymentIntentId })
	return appUrlWithPath(`/book-appointments?${params.toString()}`)
}

/** AltPayNet redirect after client token purchase checkout. */
export function tlpeTokenPurchaseCallbackUrl(paymentIntentId: string): string {
	const params = new URLSearchParams({ payment: "return", paymentIntentId, focus: "tokens" })
	return appUrlWithPath(`/profile?${params.toString()}`)
}

/** AltPayNet redirect after sub-org admin pays a quoted token allocation. */
export function tlpeSubOrgTokenAllocationCallbackUrl(paymentIntentId: string): string {
	const params = new URLSearchParams({ payment: "return", paymentIntentId })
	return appUrlWithPath(`/admin/tokens?${params.toString()}`)
}

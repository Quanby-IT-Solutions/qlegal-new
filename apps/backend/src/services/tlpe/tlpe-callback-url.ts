import { tlpePaymentReturnBaseUrl } from "@/config/env.config"

function appUrlWithPath(pathWithQuery: string): string {
	const path = pathWithQuery.startsWith("/") ? pathWithQuery : `/${pathWithQuery}`
	return `${tlpePaymentReturnBaseUrl()}${path}`
}

/** AltPayNet redirect after legacy ENB inspect/copy fee checkout (CTC uses signed callback). */
export function tlpeEnbAccessPaymentCallbackUrl(requestId: string): string {
	const params = new URLSearchParams({ payment: "return", requestId })
	return appUrlWithPath(`/registry?${params.toString()}`)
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

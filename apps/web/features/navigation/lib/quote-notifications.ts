import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import { formatDistanceToNowStrict } from "date-fns"

export type QuoteNotificationItem = {
	id: string
	kind: "quote"
	title: string
	body: string
	time: string
	href: string
	urgency: "critical"
	sortAt: number
}

function toTimestamp(iso: string | Date | null | undefined): number {
	if (!iso) return 0
	const date = iso instanceof Date ? iso : new Date(iso)
	return date.getTime()
}

function formatNotificationTime(iso: string | Date | null | undefined): string {
	if (!iso) return "Just now"
	try {
		const date = iso instanceof Date ? iso : new Date(iso)
		return formatDistanceToNowStrict(date, { addSuffix: true })
	} catch {
		return ""
	}
}

function formatPhp(amount: number | null | undefined): string | null {
	if (typeof amount !== "number" || amount <= 0) return null
	return `₱${amount.toLocaleString("en-PH")}`
}

type QuoteAppointment = Pick<
	Appointment,
	| "id"
	| "title"
	| "status"
	| "clientId"
	| "enpName"
	| "quoteSentAt"
	| "quoteTotalPhp"
	| "viewerIsGuestInvitee"
>

type QuoteReview = Pick<
	DocumentReviewRequest,
	| "id"
	| "title"
	| "status"
	| "enpName"
	| "quoteSentAt"
	| "quoteTotalPhp"
	| "quoteAppointmentId"
>

function quoteBody(enpName: string | null | undefined, title: string, amountPhp: number | null | undefined) {
	const amount = formatPhp(amountPhp)
	return [enpName?.trim() || null, title.trim() || "Document", amount].filter(Boolean).join(" · ")
}

/**
 * Unpaid quotes the client still needs to review/pay. Stays in the bell while
 * status is `quote_sent` (disappears once paid, expired, or cancelled).
 */
export function buildQuoteNotifications(
	appointments: QuoteAppointment[],
	reviews: QuoteReview[],
	viewerId: string
): QuoteNotificationItem[] {
	if (!viewerId) return []

	const items: QuoteNotificationItem[] = []
	const coveredAppointmentIds = new Set<string>()

	for (const review of reviews) {
		if (review.status !== "quote_sent" || !review.quoteSentAt) continue
		const appointmentId = review.quoteAppointmentId?.trim() || null
		if (appointmentId) coveredAppointmentIds.add(appointmentId)

		const sortAt = toTimestamp(review.quoteSentAt)
		const title = review.title.trim() || "Document"
		items.push({
			id: `quote-review-${review.id}`,
			kind: "quote",
			title: "Quote ready",
			body: quoteBody(review.enpName, title, review.quoteTotalPhp),
			time: formatNotificationTime(review.quoteSentAt),
			href: `/upload-document/${encodeURIComponent(review.id)}`,
			urgency: "critical",
			sortAt,
		})
	}

	for (const appointment of appointments) {
		if (appointment.status !== "quote_sent" || !appointment.quoteSentAt) continue
		if (appointment.clientId !== viewerId) continue
		if (appointment.viewerIsGuestInvitee) continue
		if (coveredAppointmentIds.has(appointment.id)) continue

		const sortAt = toTimestamp(appointment.quoteSentAt)
		const title = appointment.title.trim() || "Booking"
		items.push({
			id: `quote-appointment-${appointment.id}`,
			kind: "quote",
			title: "Quote ready",
			body: quoteBody(appointment.enpName, title, appointment.quoteTotalPhp),
			time: formatNotificationTime(appointment.quoteSentAt),
			href: `/appointments/${encodeURIComponent(appointment.id)}`,
			urgency: "critical",
			sortAt,
		})
	}

	return items.sort((a, b) => b.sortAt - a.sortAt)
}

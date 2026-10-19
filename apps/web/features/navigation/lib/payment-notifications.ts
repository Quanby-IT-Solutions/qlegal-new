import type { Appointment } from "@repo/contracts"

/** How long a paid booking stays in the bell after the client paid. */
export const PAYMENT_NOTIFICATION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

const PAID_STATUSES = new Set<Appointment["status"]>(["confirmed", "in_session", "ended"])

type PaymentAppointment = Pick<
	Appointment,
	| "id"
	| "title"
	| "status"
	| "enpId"
	| "clientId"
	| "clientName"
	| "bookingPaymentMethod"
	| "confirmedAt"
	| "quoteTotalPhp"
>

/** Bookings this notary was paid for, as the client sees them across the table. */
function isNotaryBooking(appointment: PaymentAppointment, viewerId: string): boolean {
	return appointment.enpId === viewerId && appointment.clientId !== viewerId
}

/**
 * What to tell the notary about a booking the client just paid for, as a short headline and
 * the detail under it.
 *
 * Online payment is money received; cash means the client committed to pay at the session,
 * so the wording says so rather than claiming a payment that has not happened yet. Some
 * confirm paths (hybrid set-up, a ₱0 billing arrangement) record no method at all — those
 * say the booking is confirmed and nothing about money.
 */
export function paymentNotificationText(appointment: PaymentAppointment): {
	title: string
	body: string
} {
	const title = appointment.title.trim() || "Booking"
	const amount =
		typeof appointment.quoteTotalPhp === "number" && appointment.quoteTotalPhp > 0
			? `₱${appointment.quoteTotalPhp.toLocaleString("en-PH")}`
			: null
	const detail = [appointment.clientName, title, amount].filter(Boolean).join(" · ")

	if (!appointment.bookingPaymentMethod) {
		return { title: "Booking confirmed", body: detail }
	}
	if (appointment.bookingPaymentMethod === "cash") {
		return { title: "Booking confirmed · cash at session", body: detail }
	}
	return { title: "Payment received", body: detail }
}

/** Recent paid bookings for the bell, newest first. */
export function recentPaymentAppointments<T extends PaymentAppointment>(
	appointments: T[],
	viewerId: string,
	now: number = Date.now()
): T[] {
	return appointments
		.filter(a => {
			if (!isNotaryBooking(a, viewerId)) return false
			if (!PAID_STATUSES.has(a.status) || !a.confirmedAt) return false
			const confirmedAt = new Date(a.confirmedAt).getTime()
			return Number.isFinite(confirmedAt) && now - confirmedAt <= PAYMENT_NOTIFICATION_WINDOW_MS
		})
		.sort((a, b) => new Date(b.confirmedAt!).getTime() - new Date(a.confirmedAt!).getTime())
}

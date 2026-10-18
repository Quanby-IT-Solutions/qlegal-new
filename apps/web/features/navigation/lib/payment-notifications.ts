import type { Appointment } from "@repo/contracts"

/** How long a paid booking stays in the bell after the client paid. */
export const PAYMENT_NOTIFICATION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

const PAID_STATUSES = new Set<Appointment["status"]>(["confirmed", "in_session", "ended"])
const AWAITING_PAYMENT_STATUSES = new Set<Appointment["status"]>(["pending", "quote_sent"])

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
 * What to tell the notary about a booking the client just paid for.
 *
 * Online payment is money received; cash means the client committed to pay at the session,
 * so the wording says so rather than claiming a payment that has not happened yet.
 */
export function paymentNotificationMessage(appointment: PaymentAppointment): string {
	const title = appointment.title.trim() || "a booking"
	const amount =
		typeof appointment.quoteTotalPhp === "number" && appointment.quoteTotalPhp > 0
			? `₱${appointment.quoteTotalPhp.toLocaleString("en-PH")}`
			: null

	if (appointment.bookingPaymentMethod === "cash") {
		return `${appointment.clientName} confirmed ${title} — paying${amount ? ` ${amount}` : ""} in cash at the session`
	}
	return `${appointment.clientName} paid${amount ? ` ${amount}` : ""} for ${title} — session confirmed`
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
			if (!PAID_STATUSES.has(a.status) || !a.bookingPaymentMethod || !a.confirmedAt) return false
			const confirmedAt = new Date(a.confirmedAt).getTime()
			return Number.isFinite(confirmedAt) && now - confirmedAt <= PAYMENT_NOTIFICATION_WINDOW_MS
		})
		.sort((a, b) => new Date(b.confirmedAt!).getTime() - new Date(a.confirmedAt!).getTime())
}

/**
 * Bookings that went from waiting on the client's payment to paid since the last look.
 *
 * `previous` is the status each booking had the last time the list was read; a booking
 * seen for the first time is not news — the bell already shows it.
 */
export function newlyPaidAppointments<T extends PaymentAppointment>(
	appointments: T[],
	previous: ReadonlyMap<string, Appointment["status"]>,
	viewerId: string
): T[] {
	return appointments.filter(a => {
		const before = previous.get(a.id)
		return (
			before !== undefined &&
			AWAITING_PAYMENT_STATUSES.has(before) &&
			PAID_STATUSES.has(a.status) &&
			isNotaryBooking(a, viewerId)
		)
	})
}

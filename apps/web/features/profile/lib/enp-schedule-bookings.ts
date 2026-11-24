import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import { toDateKeyInZone } from "@/core/lib/to-date-key-in-zone"
import { formatTimeAmPm } from "@/features/profile/lib/enp-sample-schedule"

export interface EnpScheduleBooking {
	id: string
	dateKey: string
	/** HH:mm in the booking timezone */
	time: string
	clientName: string
	initials: string
	/** Short chip label, e.g. "Consult" or "REN" */
	sessionLabel: string
	source: "appointment" | "pending_review"
	scheduledAtIso: string
}

const ACTIVE_APPOINTMENT_STATUSES = new Set(["pending", "quote_sent", "confirmed", "in_session"])

const PENDING_REVIEW_STATUSES = new Set(["pending", "quote_sent"])

function initialsFromName(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return "?"
	if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
	return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase()
}

function sessionLabel(input: {
	appointmentPurpose?: string | null
	sessionMode: Appointment["sessionMode"] | DocumentReviewRequest["sessionMode"]
}): string {
	// REN/IEN abbreviate remote / in-person *notarization*. A consultation is always a remote
	// video session, so its chip names the service and skips the mode.
	if ((input.appointmentPurpose ?? "notarization") === "consultation") {
		return "Consult"
	}
	return input.sessionMode === "remote"
		? "REN"
		: input.sessionMode === "in_person"
			? "IEN"
			: "Hybrid"
}

function timeInZone(iso: string, timeZone: string): string | null {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return null
	const parts = new Intl.DateTimeFormat("en-GB", {
		timeZone,
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	}).formatToParts(date)
	const hour = parts.find(p => p.type === "hour")?.value
	const minute = parts.find(p => p.type === "minute")?.value
	if (!hour || !minute) return null
	return `${hour}:${minute}`
}

function bookingFromInstant(input: {
	id: string
	iso: string
	clientName: string
	appointmentPurpose?: string | null
	sessionMode: Appointment["sessionMode"]
	source: EnpScheduleBooking["source"]
	timeZone: string
}): EnpScheduleBooking | null {
	const date = new Date(input.iso)
	if (Number.isNaN(date.getTime())) return null
	const time = timeInZone(input.iso, input.timeZone)
	if (!time) return null
	return {
		id: input.id,
		dateKey: toDateKeyInZone(date, input.timeZone),
		time,
		clientName: input.clientName.trim() || "Client",
		initials: initialsFromName(input.clientName),
		sessionLabel: sessionLabel({
			appointmentPurpose: input.appointmentPurpose,
			sessionMode: input.sessionMode,
		}),
		source: input.source,
		scheduledAtIso: new Date(input.iso).toISOString(),
	}
}

/** Confirmed / active appointments on the ENP calendar. */
export function bookingsFromAppointments(
	appointments: Appointment[],
	timeZone: string
): EnpScheduleBooking[] {
	const out: EnpScheduleBooking[] = []
	for (const appointment of appointments) {
		if (!ACTIVE_APPOINTMENT_STATUSES.has(appointment.status)) continue
		const booking = bookingFromInstant({
			id: `apt:${appointment.id}`,
			iso: appointment.scheduledAt,
			clientName: appointment.clientName,
			appointmentPurpose: appointment.appointmentPurpose,
			sessionMode: appointment.sessionMode,
			source: "appointment",
			timeZone,
		})
		if (booking) out.push(booking)
	}
	return out
}

/**
 * Client-proposed consultation times from directed reviews that are not yet
 * converted into an appointment (Find a Notary / document review flow).
 */
export function bookingsFromPendingReviews(
	reviews: DocumentReviewRequest[],
	timeZone: string
): EnpScheduleBooking[] {
	const out: EnpScheduleBooking[] = []
	for (const review of reviews) {
		if (!PENDING_REVIEW_STATUSES.has(review.status)) continue
		if (review.approvedAppointmentId || review.quoteAppointmentId) continue
		const slots =
			review.proposedSlots.length > 0
				? review.proposedSlots
				: review.quoteScheduledAt
					? [review.quoteScheduledAt]
					: []
		for (const [index, iso] of slots.entries()) {
			const booking = bookingFromInstant({
				id: `review:${review.id}:${index}`,
				iso,
				clientName: review.clientName,
				appointmentPurpose: review.appointmentPurpose,
				sessionMode: review.sessionMode,
				source: "pending_review",
				timeZone,
			})
			if (booking) out.push(booking)
		}
	}
	return out
}

export function mergeScheduleBookings(
	appointments: Appointment[],
	reviews: DocumentReviewRequest[],
	timeZone: string
): EnpScheduleBooking[] {
	const merged = [
		...bookingsFromAppointments(appointments, timeZone),
		...bookingsFromPendingReviews(reviews, timeZone),
	]
	return merged.toSorted((a, b) => Date.parse(a.scheduledAtIso) - Date.parse(b.scheduledAtIso))
}

export function bookingsForDate(
	bookings: EnpScheduleBooking[],
	dateKey: string
): EnpScheduleBooking[] {
	return bookings.filter(booking => booking.dateKey === dateKey)
}

export function bookingForSlot(
	bookings: EnpScheduleBooking[],
	dateKey: string,
	time: string
): EnpScheduleBooking | undefined {
	return bookings.find(booking => booking.dateKey === dateKey && booking.time === time)
}

export function bookingDateKeys(bookings: EnpScheduleBooking[]): string[] {
	return [...new Set(bookings.map(booking => booking.dateKey))]
}

export function formatBookingChipTime(booking: EnpScheduleBooking): string {
	return formatTimeAmPm(booking.time)
}

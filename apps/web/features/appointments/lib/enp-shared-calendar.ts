import type { Appointment } from "@repo/contracts"

import { appointmentsForSessionList } from "@/features/appointments/lib/appointments-for-session-list"
import {
	transactionDayKey,
	transactionStart,
	transactionViewDetailsDestination,
} from "@/features/notary-directory/lib/transaction-calendar"
import { isConsultationOnlyPurpose } from "@/features/profile/lib/account-role-badge"

/** Sessions the ENP conducts, versus documents they sent to another ENP. */
export type EnpCalendarSource = "scheduled" | "uploaded"

export type EnpCalendarEntry = {
	appointment: Appointment
	source: EnpCalendarSource
	start: Date
	end: Date
}

export function enpCalendarSource(
	appointment: Pick<Appointment, "enpId">,
	viewerId: string | undefined
): EnpCalendarSource {
	return viewerId && appointment.enpId === viewerId ? "scheduled" : "uploaded"
}

/**
 * Notarization document-review checkout shells stay off Appointments calendar.
 * Consultation quote holds keep a real meeting time and belong on it.
 */
export function keepOnEnpAppointmentsCalendar(
	appointment: Pick<Appointment, "status" | "appointmentPurpose">
): boolean {
	if (appointment.status !== "quote_sent") return true
	return isConsultationOnlyPurpose(appointment.appointmentPurpose)
}

/**
 * One calendar row per booking. Notary-side rows win when the same id is in both lists.
 * Source follows who the viewer is on that booking: the notary, or the person who uploaded it.
 */
export function buildEnpCalendarEntries(
	scheduled: Appointment[],
	uploaded: Appointment[],
	viewerId: string | undefined
): EnpCalendarEntry[] {
	const byId = new Map<string, Appointment>()
	for (const appointment of scheduled) byId.set(appointment.id, appointment)
	for (const appointment of uploaded)
		if (!byId.has(appointment.id)) byId.set(appointment.id, appointment)

	const entries: EnpCalendarEntry[] = []
	for (const appointment of appointmentsForSessionList([...byId.values()])) {
		const start = transactionStart(appointment)
		if (!start) continue
		entries.push({
			appointment,
			source: enpCalendarSource(appointment, viewerId),
			start,
			end: new Date(start.getTime() + appointment.durationMinutes * 60_000),
		})
	}
	return entries
}

export function groupEnpCalendarByDay(
	entries: EnpCalendarEntry[]
): Map<string, EnpCalendarEntry[]> {
	const byDay = new Map<string, EnpCalendarEntry[]>()
	for (const entry of entries) {
		const key = transactionDayKey(entry.start)
		const day = byDay.get(key) ?? []
		day.push(entry)
		byDay.set(key, day)
	}
	for (const day of byDay.values()) day.sort((a, b) => a.start.getTime() - b.start.getTime())
	return byDay
}

/**
 * Where Appointments calendar "View details" goes.
 *
 * Sessions the ENP conducts always open the appointment page. Documents the ENP uploaded
 * for another notary open the existing document-review page when a linked upload exists,
 * otherwise they fall back to the appointment page.
 */
export function enpAppointmentsCalendarDetailsHref(
	appointment: Pick<Appointment, "id" | "status"> &
		Partial<Pick<Appointment, "viewerIsGuestInvitee">>,
	source: EnpCalendarSource,
	uploadIdByAppointment: ReadonlyMap<string, string>
): `/appointments/${string}` | `/upload-document/${string}` {
	if (source === "uploaded") {
		const destination = transactionViewDetailsDestination(appointment, uploadIdByAppointment, {
			opensPage: true,
		})
		if (destination.kind === "upload") return `/upload-document/${destination.uploadId}`
	}
	return `/appointments/${appointment.id}`
}

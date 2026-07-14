import { format, parseISO } from "date-fns"

import type { Appointment } from "@repo/contracts"

function scheduledParts(scheduledAt: string): { date: string; time: string } {
	try {
		const d = parseISO(scheduledAt)
		return { date: format(d, "yyyy-MM-dd"), time: format(d, "HH:mm") }
	} catch {
		return { date: "", time: "" }
	}
}

/** Map API appointment to row view model used by `AppointmentRow`. */
export function toRowAppointment(a: Appointment) {
	const { date, time } = scheduledParts(a.scheduledAt)
	return {
		...a,
		notaryName: a.enpName,
		notaryId: a.enpId,
		scheduledDate: date,
		scheduledTime: time,
		purpose: a.description ?? a.title,
		mode: a.sessionMode === "in_person" ? ("in-person" as const) : a.sessionMode,
	}
}

export type AppointmentRowModel = ReturnType<typeof toRowAppointment>

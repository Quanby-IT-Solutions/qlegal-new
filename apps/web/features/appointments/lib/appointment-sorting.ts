import type { Appointment } from "@repo/contracts"

export function sortAppointmentsEarliestFirst<T extends Pick<Appointment, "scheduledAt">>(
	appointments: T[]
): T[] {
	return [...appointments].sort(
		(a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
	)
}

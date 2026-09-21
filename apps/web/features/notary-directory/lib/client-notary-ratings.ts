/** Client-side ENP ratings after ended sessions (local until a ratings API exists). */

export interface ClientNotaryRating {
	appointmentId: string
	enpId: string
	enpName: string
	rating: number
	comment: string
	ratedAt: string
}

const STORAGE_KEY = "qlegal.find-notary.client-ratings"

function readAll(): Record<string, ClientNotaryRating> {
	if (typeof window === "undefined") return {}
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY)
		if (!raw) return {}
		const parsed = JSON.parse(raw) as Record<string, ClientNotaryRating>
		return parsed && typeof parsed === "object" ? parsed : {}
	} catch {
		return {}
	}
}

function writeAll(next: Record<string, ClientNotaryRating>) {
	if (typeof window === "undefined") return
	window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
}

export function getClientNotaryRating(appointmentId: string): ClientNotaryRating | null {
	return readAll()[appointmentId] ?? null
}

export function hasClientRatedAppointment(appointmentId: string): boolean {
	return Boolean(getClientNotaryRating(appointmentId))
}

export function saveClientNotaryRating(input: {
	appointmentId: string
	enpId: string
	enpName: string
	rating: number
	comment?: string
}): ClientNotaryRating {
	const entry: ClientNotaryRating = {
		appointmentId: input.appointmentId,
		enpId: input.enpId,
		enpName: input.enpName,
		rating: Math.min(5, Math.max(1, Math.round(input.rating))),
		comment: input.comment?.trim() ?? "",
		ratedAt: new Date().toISOString(),
	}
	const all = readAll()
	all[input.appointmentId] = entry
	writeAll(all)
	return entry
}

/** Latest unrated ended appointment id per ENP (if any). */
export function findUnratedAppointmentForEnp(
	enpId: string,
	endedAppointments: Array<{ id: string; enpId: string; scheduledAt: string }>
): string | null {
	const forEnp = endedAppointments
		.filter(item => item.enpId === enpId)
		.toSorted((a, b) => b.scheduledAt.localeCompare(a.scheduledAt))

	for (const appointment of forEnp) {
		if (!hasClientRatedAppointment(appointment.id)) return appointment.id
	}
	return null
}

import { DEFAULT_CONSULTATION_DURATION_MINUTES } from "@repo/contracts"

export interface ConsultationBookingTarget {
	enpId: string
	enpDisplayName: string
	scheduledAtIso: string
	durationMinutes?: number
}

/** Same handoff as Find a Lawyer: Uploads opens with the lawyer + slot locked for a REN consultation. */
export function consultationBookingHref(target: ConsultationBookingTarget): string {
	const params = new URLSearchParams({
		enpId: target.enpId,
		enpName: target.enpDisplayName,
		upload: "1",
		scheduledAt: target.scheduledAtIso,
		purpose: "consultation",
		mode: "remote",
		durationMinutes: String(target.durationMinutes ?? DEFAULT_CONSULTATION_DURATION_MINUTES),
	})
	return `/book-appointments?${params.toString()}`
}

export function consultationAuthHref(kind: "login" | "register", bookingHref: string): string {
	const params = new URLSearchParams({ redirect: bookingHref })
	if (kind === "login") params.set("intent", "signin")
	return `/${kind}?${params.toString()}`
}

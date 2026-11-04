import { DEFAULT_CONSULTATION_DURATION_MINUTES } from "@repo/contracts"

export type BookingPurpose = "consultation" | "notarization"

export interface ConsultationBookingTarget {
	enpId: string
	enpDisplayName: string
	scheduledAtIso: string
	durationMinutes?: number
	purpose?: BookingPurpose
}

/** Open Uploads with the selected professional, schedule, and service preserved through auth. */
export function consultationBookingHref(target: ConsultationBookingTarget): string {
	const purpose = target.purpose ?? "consultation"
	const params = new URLSearchParams({
		enpId: target.enpId,
		enpName: target.enpDisplayName,
		upload: "1",
		scheduledAt: target.scheduledAtIso,
		purpose,
	})
	// Consultations are always remote. Notarization uploads let the client pick REN, IEN, or Hybrid.
	if (purpose === "consultation") {
		params.set("mode", "remote")
		params.set(
			"durationMinutes",
			String(target.durationMinutes ?? DEFAULT_CONSULTATION_DURATION_MINUTES)
		)
	}
	return `/book-appointments?${params.toString()}`
}

export function consultationAuthHref(kind: "login" | "register", bookingHref: string): string {
	const params = new URLSearchParams({ redirect: bookingHref })
	if (kind === "login") params.set("intent", "signin")
	return `/${kind}?${params.toString()}`
}

import { manilaCalendarDate } from "@/modules/v1/sessions/lib/manila-calendar-date"

import type { GovernmentIdValidation } from "./government-id-expiry-validation"

export type EnpGovernmentIdNoticeKind = "lapses_before_session" | "expired" | "reverified"

/**
 * Notice to send now, or null when the stored notice is already current.
 * `expired` is past grace, or past the Manila expiry date when a session is already booked.
 * `lapses_before_session` is a still-valid ID whose Manila expiry is before the session date.
 * `reverified` follows either of those once the ID is current again.
 */
export function enpGovernmentIdNotice(input: {
	validation: GovernmentIdValidation
	scheduledAt: Date | null
	previous: string | null
}): EnpGovernmentIdNoticeKind | null {
	const warning = warningKind(input.validation, input.scheduledAt)
	if (warning) {
		return warning === input.previous ? null : warning
	}
	if (input.validation.blocked || input.validation.pendingReview) return null
	if (input.previous === "expired" || input.previous === "lapses_before_session") {
		return "reverified"
	}
	return null
}

function warningKind(
	validation: GovernmentIdValidation,
	scheduledAt: Date | null
): "expired" | "lapses_before_session" | null {
	const sessionBooked = scheduledAt !== null && !Number.isNaN(scheduledAt.getTime())
	if (validation.lapseIdentity) return "expired"
	if (validation.withinGrace && sessionBooked) return "expired"
	const expiry = validation.governmentIdExpiry
	if (!expiry || !sessionBooked || !scheduledAt) return null
	const sessionYmd = manilaCalendarDate(scheduledAt)
	const lapsesBefore =
		expiry < sessionYmd &&
		(validation.expiresToday || (validation.daysRemaining !== null && validation.daysRemaining > 0))
	return lapsesBefore ? "lapses_before_session" : null
}

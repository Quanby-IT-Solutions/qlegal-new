/** Client-selectable REN notarization session lengths at upload. */
export const REN_SESSION_DURATION_OPTIONS_MINUTES = [30, 60, 120] as const

export type RenSessionDurationMinutes = (typeof REN_SESSION_DURATION_OPTIONS_MINUTES)[number]

/** Matches {@link REN_DEFAULT_DURATION_MINUTES} / first free REN meeting block. */
export const DEFAULT_REN_SESSION_DURATION_MINUTES = 30 as const

/** Document count at which a longer session (1–2 hours) is recommended. */
export const REN_SESSION_LONGER_DURATION_DOC_THRESHOLD = 3 as const

export function isRenSessionDurationMinutes(value: number): value is RenSessionDurationMinutes {
	return (REN_SESSION_DURATION_OPTIONS_MINUTES as readonly number[]).includes(value)
}

/**
 * Recommended length from document count.
 * 1–2 documents → 30 minutes; 3+ → 60 minutes (client may still pick 30 or 120).
 */
export function recommendedRenSessionDurationMinutes(
	documentCount: number
): RenSessionDurationMinutes {
	const count = Number.isFinite(documentCount) ? Math.max(0, Math.floor(documentCount)) : 0
	return count >= REN_SESSION_LONGER_DURATION_DOC_THRESHOLD ? 60 : 30
}

/** Shown on the notarization upload / details step so clients pick an appropriate length. */
export const REN_SESSION_DURATION_ADVISORY =
	"For 1–2 documents, a 30-minute session is recommended. For 3 or more documents, please consider booking a 1-hour or 2-hour session. Additional time may be requested during the session, subject to extra fees."

export function formatRenSessionDurationLabel(durationMinutes: number): string {
	if (durationMinutes < 60) return `${durationMinutes} Minutes`
	const hours = Math.floor(durationMinutes / 60)
	const minutes = durationMinutes % 60
	if (minutes === 0) return hours === 1 ? "1 Hour" : `${hours} Hours`
	if (hours === 1) return `1 Hour ${minutes} Minutes`
	return `${hours} Hours ${minutes} Minutes`
}

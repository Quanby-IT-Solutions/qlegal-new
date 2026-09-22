/** Consultation length is chosen by the client in 30-minute steps. */
export const CONSULTATION_DURATION_STEP_MINUTES = 30 as const

/** Product rate: ₱50 per 30-minute interval. */
export const CONSULTATION_RATE_PHP_PER_STEP = 50 as const

/** Allowed consultation lengths (30 min → 3 hours). */
export const CONSULTATION_DURATION_OPTIONS_MINUTES = [
	30, 60, 90, 120, 150, 180,
] as const

export type ConsultationDurationMinutes =
	(typeof CONSULTATION_DURATION_OPTIONS_MINUTES)[number]

export const DEFAULT_CONSULTATION_DURATION_MINUTES = 30 as const

export function isConsultationDurationMinutes(
	value: number
): value is ConsultationDurationMinutes {
	return (CONSULTATION_DURATION_OPTIONS_MINUTES as readonly number[]).includes(value)
}

/** Fee in PHP for a consultation lasting `durationMinutes` (must be a step multiple). */
export function consultationFeePhpForDuration(durationMinutes: number): number {
	const steps = Math.max(1, Math.ceil(durationMinutes / CONSULTATION_DURATION_STEP_MINUTES))
	return steps * CONSULTATION_RATE_PHP_PER_STEP
}

export function formatConsultationDurationLabel(durationMinutes: number): string {
	if (durationMinutes < 60) return `${durationMinutes} minutes`
	const hours = Math.floor(durationMinutes / 60)
	const minutes = durationMinutes % 60
	if (minutes === 0) return hours === 1 ? "1 hour" : `${hours} hours`
	if (hours === 1) return `1 hour ${minutes} minutes`
	return `${hours} hours ${minutes} minutes`
}

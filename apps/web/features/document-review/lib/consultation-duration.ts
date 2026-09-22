import {
	CONSULTATION_DEFAULT_DURATION_MINUTES,
	CONSULTATION_TOKEN_BLOCK_MINUTES,
} from "@repo/contracts"

/** Max consultation quote length (3 hours) — keeps Qredit estimates bounded. */
export const CONSULTATION_DURATION_MAX_MINUTES = 180 as const

export function clampConsultationDurationMinutes(minutes: number | null | undefined): number {
	const raw = Number(minutes)
	const mins =
		Number.isFinite(raw) && raw > 0
			? Math.floor(raw)
			: CONSULTATION_DEFAULT_DURATION_MINUTES
	const stepped =
		Math.round(mins / CONSULTATION_TOKEN_BLOCK_MINUTES) * CONSULTATION_TOKEN_BLOCK_MINUTES
	return Math.min(
		CONSULTATION_DURATION_MAX_MINUTES,
		Math.max(CONSULTATION_DEFAULT_DURATION_MINUTES, stepped || CONSULTATION_DEFAULT_DURATION_MINUTES)
	)
}

export function stepConsultationDurationMinutes(
	current: number,
	deltaBlocks: 1 | -1
): number {
	return clampConsultationDurationMinutes(
		current + deltaBlocks * CONSULTATION_TOKEN_BLOCK_MINUTES
	)
}

/** e.g. 30 → "30 minutes", 60 → "1 hour", 90 → "1 hour 30 minutes" */
export function formatConsultationDurationLabel(minutes: number): string {
	const mins = clampConsultationDurationMinutes(minutes)
	if (mins < 60) return `${mins} minutes`
	const hours = Math.floor(mins / 60)
	const rem = mins % 60
	const hourPart = hours === 1 ? "1 hour" : `${hours} hours`
	if (rem === 0) return hourPart
	return `${hourPart} ${rem} minutes`
}

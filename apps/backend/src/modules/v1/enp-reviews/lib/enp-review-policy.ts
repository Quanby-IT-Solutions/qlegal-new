import type { EnpReviewSummary } from "@repo/contracts"

export type EnpReviewEligibilityInput = {
	callerUserId: string
	clientUserId: string
	enpUserId: string
	status: string
	kind: string
	parentAppointmentId: string | null
}

export type EnpReviewIneligibleReason =
	| "not_client"
	| "not_ended"
	| "self_booking"
	| "not_reviewable_kind"
	| "split_child"

/** Null when the caller may rate this appointment's ENP. */
export function enpReviewIneligibleReason(
	input: EnpReviewEligibilityInput
): EnpReviewIneligibleReason | null {
	if (input.callerUserId !== input.clientUserId) return "not_client"
	if (input.clientUserId === input.enpUserId) return "self_booking"
	if (input.kind === "commission_hearing") return "not_reviewable_kind"
	/** Split-REN children roll up into the parent booking, which is the one the client rates. */
	if (input.parentAppointmentId) return "split_child"
	if (input.status !== "ended") return "not_ended"
	return null
}

/** “Clarence Vega” → { displayName: “Clarence V.”, initials: “CV” }. */
export function maskReviewerName(fullName: string | null | undefined): {
	displayName: string
	initials: string
} {
	const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { displayName: "Verified client", initials: "C" }
	const first = parts[0]!
	const last = parts.length > 1 ? parts[parts.length - 1]! : ""
	const lastInitial = last ? last[0]!.toUpperCase() : ""
	return {
		displayName: lastInitial ? `${first} ${lastInitial}.` : first,
		initials: `${first[0]!.toUpperCase()}${lastInitial}`,
	}
}

/** Builds the summary from per-star counts (rating → count). */
export function buildEnpReviewSummary(
	counts: ReadonlyArray<{ rating: number; count: number }>
): EnpReviewSummary {
	const distribution = [0, 0, 0, 0, 0]
	let total = 0
	let sum = 0
	for (const { rating, count } of counts) {
		if (rating < 1 || rating > 5 || count <= 0) continue
		distribution[5 - rating]! += count
		total += count
		sum += rating * count
	}
	return {
		average: roundRating(total ? sum / total : 0),
		count: total,
		distribution,
	}
}

export function roundRating(value: number): number {
	return Math.round(value * 10) / 10
}

/** Maps a left-joined `avg(rating)` / `count(*)` (null when the ENP has no reviews) to directory fields. */
export function directoryReviewStats(
	avgRating: string | number | null | undefined,
	reviewCount: string | number | null | undefined
): { rating: number; reviewCount: number } {
	const countNum = Number(reviewCount ?? 0)
	const avgNum = Number(avgRating ?? 0)
	if (!Number.isFinite(countNum) || countNum <= 0) return { rating: 0, reviewCount: 0 }
	return {
		rating: Number.isFinite(avgNum) ? roundRating(avgNum) : 0,
		reviewCount: Math.trunc(countNum),
	}
}

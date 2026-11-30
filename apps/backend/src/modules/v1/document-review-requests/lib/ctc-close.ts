import type { CtcStage } from "@repo/contracts"

/**
 * RON-149: every way a Certified True Copy ends leaves a closed stage. Only denyCtc denies (with
 * the official Denial letter); cancel, quote decline, ENP close and expiry mark it "cancelled".
 */

/** Stages a CTC can be cancelled from (before payment is confirmed). */
export const CTC_CANCELLABLE_STAGES = [
	"received",
	"under_review",
	"approved_awaiting_payment",
] as const satisfies readonly CtcStage[]

/** Review statuses that close a request for good. */
export const CTC_CLOSED_REVIEW_STATUSES = ["cancelled", "declined", "rejected"] as const

export const CTC_REJECT_USE_DENY_MESSAGE =
	"A Certified True Copy request under review can only be denied with the official Denial letter. Use Deny."

export const CTC_NOT_CANCELLABLE_MESSAGE =
	"This Certified True Copy request can't be cancelled: its payment is confirmed or it is already closed."

export function ctcStageIsCancellable(stage: string | null | undefined): boolean {
	return (CTC_CANCELLABLE_STAGES as readonly string[]).includes(stage ?? "")
}

/** Stage written when a CTC review closes without a denial. Non-CTC reviews stay null. */
export function ctcStageAfterClose<T extends string | null>(stage: T): T | "cancelled" {
	return ctcStageIsCancellable(stage) ? "cancelled" : stage
}

/**
 * Why `reject` (ENP Decline / Cancel quote) is refused for a CTC, or null when allowed. Before a
 * decision the ENP must Deny; after payment it must certify. An approved, unpaid CTC may be
 * cancelled (the principal never paid).
 */
export function ctcRejectBlockedReason(stage: string | null | undefined): string | null {
	if (!stage) return null
	if (stage === "received" || stage === "under_review") return CTC_REJECT_USE_DENY_MESSAGE
	if (stage === "approved_awaiting_payment") return null
	return CTC_NOT_CANCELLABLE_MESSAGE
}

/** Why the principal can't cancel / decline this CTC, or null when allowed. */
export function ctcClientCloseBlockedReason(stage: string | null | undefined): string | null {
	if (!stage) return null
	return ctcStageIsCancellable(stage) ? null : CTC_NOT_CANCELLABLE_MESSAGE
}

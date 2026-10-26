const EVENT = "qlegal:principal-review-attention"
const GLOW_TTL_MS = 3_500

export type PrincipalReviewAttentionStatus = "quote_sent" | "approved" | "enp_decision"

type PrincipalReviewAttentionDetail = {
	reviewRequestId: string
	status: PrincipalReviewAttentionStatus
}

const recentGlowAt = new Map<string, number>()

/**
 * Browser signal so Book Appointment cards can briefly glow when an ENP quote
 * or approval arrives over WebSocket (toast lives in PrincipalDocumentApprovedNotifier).
 */
export function emitPrincipalReviewAttention(
	reviewRequestId: string,
	status: PrincipalReviewAttentionStatus
) {
	if (typeof window === "undefined") return
	recentGlowAt.set(reviewRequestId, Date.now())
	window.dispatchEvent(
		new CustomEvent(EVENT, {
			detail: { reviewRequestId, status } satisfies PrincipalReviewAttentionDetail,
		})
	)
}

/** @deprecated Prefer emitPrincipalReviewAttention */
export function emitPrincipalReviewApproved(reviewRequestId: string) {
	emitPrincipalReviewAttention(reviewRequestId, "approved")
}

/** True once if this review was highlighted within the last few seconds (survives remounts). */
export function consumePrincipalReviewApprovedGlow(reviewRequestId: string): boolean {
	const at = recentGlowAt.get(reviewRequestId)
	if (at === null || at === undefined) return false
	recentGlowAt.delete(reviewRequestId)
	return Date.now() - at <= GLOW_TTL_MS
}

export function subscribePrincipalReviewAttention(
	callback: (reviewRequestId: string, status: PrincipalReviewAttentionStatus) => void
): () => void {
	if (typeof window === "undefined") return () => {}

	const handler = (event: Event) => {
		const detail = (event as CustomEvent<PrincipalReviewAttentionDetail>).detail
		if (detail?.reviewRequestId && detail.status) {
			callback(detail.reviewRequestId, detail.status)
		}
	}

	window.addEventListener(EVENT, handler)
	return () => window.removeEventListener(EVENT, handler)
}

/** @deprecated Prefer subscribePrincipalReviewAttention */
export function subscribePrincipalReviewApproved(
	callback: (reviewRequestId: string) => void
): () => void {
	return subscribePrincipalReviewAttention(reviewRequestId => {
		callback(reviewRequestId)
	})
}

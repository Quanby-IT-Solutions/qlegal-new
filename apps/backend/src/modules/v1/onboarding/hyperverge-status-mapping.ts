/**
 * Map HyperVerge workflow / webhook / SDK callback status strings to DB enum on `hyperverge_transactions`.
 * Kept in sync with {@link HypervergeWebhookService} semantics.
 */
export function mapHypervergeStatusToDbStatus(s: string): "success" | "fail" | "needs_review" {
	const x = s.toLowerCase().trim().replace(/\s+/g, "_")
	if (
		[
			"success",
			"auto_approved",
			"complete",
			"approved",
			"autoapproved",
			"manually_approved",
			"manuallyapproved",
			"succeeded",
			"verified",
		].includes(x)
	) {
		return "success"
	}
	if (["needs_review", "manual_review", "needsreview"].includes(x)) {
		return "needs_review"
	}
	if (
		[
			"fail",
			"failed",
			"auto_declined",
			"autodeclined",
			"manually_declined",
			"manuallydeclined",
			"declined",
			"rejected",
		].includes(x)
	) {
		return "fail"
	}
	return "fail"
}

/** A HyperVerge reviewer's dashboard decision, or null for automatic / undecided statuses. */
export function manualReviewDecision(s: string | null | undefined): "approved" | "declined" | null {
	const x = s?.toLowerCase().trim().replace(/\s+/g, "_")
	if (x === "manually_approved" || x === "manuallyapproved") return "approved"
	if (x === "manually_declined" || x === "manuallydeclined") return "declined"
	return null
}

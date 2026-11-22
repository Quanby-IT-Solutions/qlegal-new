import { z } from "zod"

/**
 * RON-125 — Certified True Copy (CTC) ENP decision.
 *
 * A review that carries any `copy_certification` document pauses after payment in
 * `awaiting_enp_approval`. The ENP then approves (signing starts, Notice of Approval) or denies
 * (Notice of Denial; the fee is not refunded).
 */
export const CtcDenialReasonEnum = z.enum([
	"insufficient_identity",
	"insufficient_authority",
	"lawful_purpose_not_established",
	"entry_not_identified",
	"overly_broad",
	"access_restricted",
	"improper_purpose",
	"missing_documents",
	"other",
])

export type CtcDenialReason = z.infer<typeof CtcDenialReasonEnum>

/** Wording from the client-provided Notice of Denial template, shared by the email and the UI. */
export const CTC_DENIAL_REASON_LABELS: Record<CtcDenialReason, string> = {
	insufficient_identity: "Insufficient proof of identity of the requesting party",
	insufficient_authority:
		"Insufficient proof of authority to act on behalf of the interested person or organization",
	lawful_purpose_not_established:
		"Lawful purpose for the request has not been sufficiently established",
	entry_not_identified:
		"The requested ENB entry or entries have not been sufficiently identified",
	overly_broad:
		"The request is overly broad or seeks access beyond the specific entry permitted under applicable rules",
	access_restricted:
		"The requested copy is restricted under applicable rules or privacy requirements",
	improper_purpose:
		"There are reasonable grounds to believe that the request may be connected to an unlawful or improper purpose",
	missing_documents: "Required supporting documents have not been submitted",
	other: "Other",
}

export const CTC_DENIAL_EXPLANATION_MAX = 4000

export const ApproveCtcReviewSchema = z.object({
	id: z.coerce.string(),
})

export type ApproveCtcReview = z.infer<typeof ApproveCtcReviewSchema>

export const DenyCtcReviewSchema = z
	.object({
		id: z.coerce.string(),
		reasons: z.array(CtcDenialReasonEnum).min(1, "Pick at least one reason").max(9),
		otherReason: z.string().trim().max(500).optional(),
		explanation: z
			.string()
			.trim()
			.min(1, "Explain the decision")
			.max(CTC_DENIAL_EXPLANATION_MAX),
	})
	.superRefine((value, ctx) => {
		if (value.reasons.includes("other") && !value.otherReason?.trim()) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Specify the other reason",
				path: ["otherReason"],
			})
		}
	})

export type DenyCtcReview = z.infer<typeof DenyCtcReviewSchema>

/** The CTC decision as returned on a review request. Null until the ENP decides. */
export const CtcDecisionSchema = z.object({
	decision: z.enum(["approved", "denied"]),
	decidedAt: z.string(),
	reasons: z.array(CtcDenialReasonEnum).default([]),
	otherReason: z.string().nullable().default(null),
	explanation: z.string().nullable().default(null),
})

export type CtcDecision = z.infer<typeof CtcDecisionSchema>

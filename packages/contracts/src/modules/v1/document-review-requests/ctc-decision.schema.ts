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

/**
 * RON-127 — the Copy Request letter the principal fills in and e-signs before submitting a
 * Certified True Copy request. Saved per document; the backend renders it to a PDF.
 */
const letterText = (max: number) => z.string().trim().max(max)

/** PNG/JPEG data URL from the signature pad. ~350 KB of base64 is ample for a signature. */
export const CTC_SIGNATURE_DATA_URL_MAX = 350_000

export const CtcRequestLetterInputSchema = z.object({
	dateOfRequest: letterText(40).min(1, "Date of request is required"),
	requestingPartyName: letterText(200).min(1, "Requesting party is required"),
	enpName: letterText(200).default(""),
	dateOfNotarization: letterText(40).default(""),
	commissionNo: letterText(100).default(""),
	documentType: letterText(200).default(""),
	principals: letterText(500).default(""),
	enfName: letterText(200).default(""),
	enbDocEntryNo: letterText(100).default(""),
	purpose: letterText(500).min(1, "Purpose is required"),
	attachments: letterText(500).default(""),
	address: letterText(300).default(""),
	email: letterText(200).default(""),
	contactNumber: letterText(50).default(""),
	signature: z.object({
		/** data:image/png;base64,… */
		imageDataUrl: z
			.string()
			.max(CTC_SIGNATURE_DATA_URL_MAX, "Signature image is too large")
			.regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/, "Signature must be a PNG or JPEG"),
		signatureType: z.enum(["drawn", "typed", "uploaded", "default"]),
	}),
})

export type CtcRequestLetterInput = z.infer<typeof CtcRequestLetterInputSchema>

/**
 * Stored / returned form: the input plus when the server accepted the signature.
 * The PDF is rendered on request (`getCtcRequestLetterPdf`); it is never a review file, so it
 * is never quoted or notarized.
 */
export const CtcRequestLetterSchema = CtcRequestLetterInputSchema.extend({
	signedAt: z.string(),
})

export type CtcRequestLetter = z.infer<typeof CtcRequestLetterSchema>

export const GetCtcRequestLetterPdfSchema = z.object({
	id: z.coerce.string(),
	fileObjectId: z.string().min(1),
})

export const CtcRequestLetterPdfSchema = z.object({
	filename: z.string(),
	/** application/pdf, base64-encoded. */
	base64: z.string(),
})

/** The CTC decision as returned on a review request. Null until the ENP decides. */
export const CtcDecisionSchema = z.object({
	decision: z.enum(["approved", "denied"]),
	decidedAt: z.string(),
	reasons: z.array(CtcDenialReasonEnum).default([]),
	otherReason: z.string().nullable().default(null),
	explanation: z.string().nullable().default(null),
})

export type CtcDecision = z.infer<typeof CtcDecisionSchema>

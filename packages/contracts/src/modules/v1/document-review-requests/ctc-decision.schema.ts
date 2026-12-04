import { z } from "zod"

import {
	EdstCountSchema,
	edstQuotedAmountPhp,
	EdstStampsSchema,
} from "../appointments/edst.schema.js"
import { ExternalPaymentDetailsSchema } from "../shared/external-payment.schema.js"

/**
 * RON-125 — Certified True Copy (CTC) ENP decision, issued as the official letters.
 *
 * The originating ENP approves or denies a request while it is Received / Under Review, before
 * any fee is quoted. Approval issues the Notice of Approval and Confirmation (status Approved
 * (Awaiting Payment)); denial issues the Notice of Declined Request (status Denied, no payment).
 * Labels below are the official template wording, verbatim.
 */

/** Approval letter, Section II.1 — Electronic Notarial Commission Verification. */
export const CtcCommissionVerificationEnum = z.enum([
	"valid_on_notarization_date",
	"referred_to_oena",
	"not_independently_established",
])
export type CtcCommissionVerification = z.infer<typeof CtcCommissionVerificationEnum>
export const CTC_COMMISSION_VERIFICATION_LABELS: Record<CtcCommissionVerification, string> = {
	valid_on_notarization_date:
		"The available records indicate that the identified Electronic Notary Public held a valid and subsisting electronic notarial commission on the date of notarization.",
	referred_to_oena:
		"The commission details have been referred to the Office of the Electronic Notary Administrator for official confirmation.",
	not_independently_established:
		"The commission information could not be independently established from the records currently available to the Facility.",
}

/** Approval letter, Section II.2 — Electronic Notarial Record Verification. */
export const CtcRecordVerificationEnum = z.enum([
	"reflected_in_facility_records",
	"enb_entry_matched",
	"reflected_in_official_reporting",
])
export type CtcRecordVerification = z.infer<typeof CtcRecordVerificationEnum>
export const CTC_RECORD_VERIFICATION_LABELS: Record<CtcRecordVerification, string> = {
	reflected_in_facility_records:
		"The identified electronic notarization is reflected in the available electronic notarial records maintained by the Facility.",
	enb_entry_matched:
		"The corresponding Electronic Notarial Book (ENB) entry has been located and matched with the transaction details provided.",
	reflected_in_official_reporting:
		"The electronic notarization record has been submitted to or reflected in the applicable official reporting records, subject to confirmation by the proper authority.",
}

/** Approval letter, Section III — Records approved for release. */
export const CtcRecordForReleaseEnum = z.enum([
	"notarized_document",
	"enb_entry",
	"transaction_record",
	"notarization_certificate",
	"other",
])
export type CtcRecordForRelease = z.infer<typeof CtcRecordForReleaseEnum>
export const CTC_RECORD_FOR_RELEASE_LABELS: Record<CtcRecordForRelease, string> = {
	notarized_document: "Copy of the electronically notarized document",
	enb_entry: "Copy of the relevant Electronic Notarial Book (ENB) entry",
	transaction_record: "Available electronic notarial transaction record",
	notarization_certificate: "Available electronic notarization certificate",
	other: "Other",
}

/** Denial letter, Section II — official reasons. */
export const CtcDenialReasonEnum = z.enum([
	"insufficient_supporting_documents",
	"lack_of_authorization",
	"unverifiable_transaction_details",
	"no_matching_records",
	"restricted_or_confidential",
	"outside_facility_authority",
	"other",
])

export type CtcDenialReason = z.infer<typeof CtcDenialReasonEnum>

/** Short reason titles (checkbox labels in the UI). */
export const CTC_DENIAL_REASON_LABELS: Record<CtcDenialReason, string> = {
	insufficient_supporting_documents: "Insufficient Supporting Documents",
	lack_of_authorization: "Lack of Authorization",
	unverifiable_transaction_details: "Unverifiable Transaction Details",
	no_matching_records: "No Matching Records Located",
	restricted_or_confidential: "Restricted or Confidential Information",
	outside_facility_authority: "Outside the Facility's Authority",
	other: "Other",
}

/** Full official reason text printed on the Denial letter. */
export const CTC_DENIAL_REASON_DESCRIPTIONS: Record<Exclude<CtcDenialReason, "other">, string> = {
	insufficient_supporting_documents:
		"The request does not contain sufficient documentation to establish the requesting party's identity, authority, or legitimate interest.",
	lack_of_authorization:
		"The requesting party has not provided the necessary authorization or legal authority to access the requested electronic notarial records.",
	unverifiable_transaction_details:
		"The information provided is insufficient to identify or locate the relevant electronic notarization or ENB entry.",
	no_matching_records:
		"No corresponding record was located within the electronic notarial records currently accessible to the Facility based on the information provided. This does not, by itself, establish that the notarization did not occur.",
	restricted_or_confidential:
		"The requested records contain information that cannot be disclosed or reproduced without the required legal authority, consent, or compliance with applicable privacy and confidentiality requirements.",
	outside_facility_authority:
		"The requested confirmation or certification must be obtained directly from the Supreme Court or the Office of the Electronic Notary Administrator.",
}

export const CTC_DENIAL_EXPLANATION_MAX = 4000
export const CTC_LIST_ITEM_MAX = 500
export const CTC_LIST_MAX_ITEMS = 10

const isoDate = z
	.string()
	.trim()
	.regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")

const listItems = z
	.array(z.string().trim().min(1).max(CTC_LIST_ITEM_MAX))
	.max(CTC_LIST_MAX_ITEMS)
	.default([])

export const ApproveCtcReviewSchema = z
	.object({
		id: z.coerce.string(),
		commissionVerification: z
			.array(CtcCommissionVerificationEnum)
			.min(1, "Tick at least one commission verification result"),
		/** Commission validity period, if verified. Prefilled from the ENP profile. */
		commissionValidFrom: isoDate.nullish(),
		commissionValidTo: isoDate.nullish(),
		recordVerification: z
			.array(CtcRecordVerificationEnum)
			.min(1, "Tick at least one record verification result"),
		recordsApproved: z
			.array(CtcRecordForReleaseEnum)
			.min(1, "Pick the records approved for release"),
		recordsApprovedOther: z.string().trim().max(CTC_LIST_ITEM_MAX).nullish(),
		/** Extra attachments the ENP lists on the letter (the request's own files are listed already). */
		additionalAttachments: listItems,
	})
	.superRefine((value, ctx) => {
		if (value.recordsApproved.includes("other") && !value.recordsApprovedOther?.trim()) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Specify the other record",
				path: ["recordsApprovedOther"],
			})
		}
		if (
			value.commissionValidFrom &&
			value.commissionValidTo &&
			value.commissionValidFrom > value.commissionValidTo
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "The validity period ends before it starts",
				path: ["commissionValidTo"],
			})
		}
	})

export type ApproveCtcReview = z.infer<typeof ApproveCtcReviewSchema>

export const DenyCtcReviewSchema = z
	.object({
		id: z.coerce.string(),
		reasons: z.array(CtcDenialReasonEnum).min(1, "Pick at least one reason").max(7),
		otherReason: z.string().trim().max(CTC_LIST_ITEM_MAX).optional(),
		explanation: z.string().trim().min(1, "Explain the decision").max(CTC_DENIAL_EXPLANATION_MAX),
		/** What the principal must supply to resubmit (numbered on the letter). Optional. */
		additionalRequirements: listItems,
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

/** Approval inputs as stored on the review (RON-125). */
export const CtcApprovalDetailsSchema = z.object({
	commissionVerification: z.array(CtcCommissionVerificationEnum),
	commissionValidFrom: z.string().nullable(),
	commissionValidTo: z.string().nullable(),
	recordVerification: z.array(CtcRecordVerificationEnum),
	recordsApproved: z.array(CtcRecordForReleaseEnum),
	recordsApprovedOther: z.string().nullable(),
	additionalAttachments: z.array(z.string()),
})

export type CtcApprovalDetails = z.infer<typeof CtcApprovalDetailsSchema>

/** The CTC decision as returned on a review request. Null until the ENP decides. */
export const CtcDecisionSchema = z.object({
	decision: z.enum(["approved", "denied"]),
	decidedAt: z.string(),
	reasons: z.array(CtcDenialReasonEnum).default([]),
	otherReason: z.string().nullable().default(null),
	explanation: z.string().nullable().default(null),
	additionalRequirements: z.array(z.string()).default([]),
	approval: CtcApprovalDetailsSchema.nullable().default(null),
	/** The issued Approval or Denial letter can be downloaded (`getCtcLetterPdf`). */
	letterAvailable: z.boolean().default(false),
})

export type CtcDecision = z.infer<typeof CtcDecisionSchema>

export const GetCtcLetterPdfSchema = z.object({
	id: z.coerce.string(),
})

/**
 * RON-126 — after approval, the originating ENP sets the CTC fee and sends the quote. The
 * principal chooses an available method after the quote is sent: proof of direct payment
 * (GCash, Maya, bank transfer) that the ENP confirms, or AltPayNet online. ₱0, waived, billing
 * arrangement and cash are not available for a CTC.
 */
export const CtcQuotePaymentChannelEnum = z.enum(["external", "altpaynet"])

/** RON-223: a Certified True Copy is not exempt from documentary stamp tax. */
export const CTC_EDST_REQUIRED_MESSAGE =
	"A Certified True Copy quote requires at least 1 eDST stamp."

/**
 * RON-223 — `feePhp` is the notarial fee only. The eDST uses the same fields as a regular
 * quote line (`edstCount` + one shared per-stamp amount/ATC in `edstStamps`), is required
 * (no default amount), and is added on top of the fee: total = fee + eDST.
 */
export const SendCtcReviewQuoteSchema = z
	.object({
		id: z.coerce.string(),
		feePhp: z.coerce
			.number()
			.int("Enter a whole peso amount")
			.min(1, "Certified True Copy fees must be above ₱0")
			.max(1_000_000),
		/** Number of eDST stamps. At least 1 for a CTC. */
		edstCount: EdstCountSchema,
		/** One shared per-stamp BIR amount + ATC (amount × `edstCount` is the eDST total). */
		edstStamps: EdstStampsSchema,
		paymentChannel: CtcQuotePaymentChannelEnum.optional(),
		externalPayment: ExternalPaymentDetailsSchema.optional(),
		notes: z.string().trim().max(1000).optional(),
	})
	.superRefine((value, ctx) => {
		if (value.edstCount < 1) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: CTC_EDST_REQUIRED_MESSAGE,
				path: ["edstCount"],
			})
		}
		if (value.edstStamps.length === 0) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Enter the eDST amount and ATC code.",
				path: ["edstStamps"],
			})
		}
		if (value.paymentChannel === "external" && !value.externalPayment) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Add the account the principal pays into",
				path: ["externalPayment"],
			})
		}
	})

export type SendCtcReviewQuote = z.infer<typeof SendCtcReviewQuoteSchema>

/** RON-223: eDST pesos on a CTC quote (per-stamp amount × stamp count). */
export function ctcQuoteEdstAmountPhp(input: {
	edstCount: number
	edstStamps: ReadonlyArray<{ amountPhp?: number | string | null; atcCode?: string | null }>
}): number {
	return edstQuotedAmountPhp(input.edstStamps, input.edstCount)
}

/** RON-223: what the principal pays for a CTC — notarial fee + eDST. */
export function ctcQuoteTotalPhp(input: {
	feePhp: number
	edstCount: number
	edstStamps: ReadonlyArray<{ amountPhp?: number | string | null; atcCode?: string | null }>
}): number {
	return Math.max(0, Math.floor(input.feePhp)) + ctcQuoteEdstAmountPhp(input)
}

/**
 * RON-223: split a quoted CTC file into its notarial fee and eDST. The stored file fee is the
 * total (fee + eDST), like regular review quotes. Older CTCs have no eDST, so the fee is the total.
 */
export function ctcQuoteBreakdown(file: {
	feePhp: number | null | undefined
	edstCount?: number | null
	edstAmountPhp?: number | null
}): { notarialFeePhp: number; edstAmountPhp: number; totalPhp: number } {
	const totalPhp = typeof file.feePhp === "number" && file.feePhp > 0 ? Math.floor(file.feePhp) : 0
	const edstAmountPhp =
		(file.edstCount ?? 0) > 0 && typeof file.edstAmountPhp === "number" && file.edstAmountPhp > 0
			? Math.min(totalPhp, Math.floor(file.edstAmountPhp))
			: 0
	return { notarialFeePhp: totalPhp - edstAmountPhp, edstAmountPhp, totalPhp }
}

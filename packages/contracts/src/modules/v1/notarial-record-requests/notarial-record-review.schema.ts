import { z } from "zod"

import {
	IDENTITY_VERIFICATION_OPTIONS,
	INSPECTION_ARRANGEMENTS,
	INSPECTION_DENIAL_REASONS,
	INSPECTION_NATURE_OPTIONS,
	INSPECTION_OUTCOMES,
	REPRODUCTION_APPROVED_ITEMS,
	REPRODUCTION_RELEASE_MODES,
	REQUEST_ASSESSMENT_OPTIONS,
	UNABLE_TO_VERIFY_REASONS,
} from "./notarial-record-request.options.js"
import { NotarialRecordRequestSummarySchema } from "./notarial-record-request.schema.js"

/**
 * RON-146 — the originating ENP reviews Inspection / Reproduction requests: the ENP-use-only
 * block, inspection decisions, reproduction Accept (1 Qredit), fee and payment, verification.
 * Only the originating ENP decides; that ENP's secretaries can view.
 */

const text = (max: number) => z.string().trim().max(max).default("")
const required = (max: number, message: string) => z.string().trim().min(1, message).max(max)
const id = z.object({ id: z.string().min(1) })

export const EnpUseOnlyInputSchema = id.extend({
	identityVerification: z.enum(IDENTITY_VERIFICATION_OPTIONS).nullable().default(null),
	requestAssessment: z.enum(REQUEST_ASSESSMENT_OPTIONS).nullable().default(null),
	confirmedArrangement: z.enum(INSPECTION_ARRANGEMENTS).nullable().default(null),
	confirmedAppointment: text(200),
	inspectionOutcome: z.enum(INSPECTION_OUTCOMES).nullable().default(null),
	remarks: text(2000),
})
export type EnpUseOnlyInput = z.input<typeof EnpUseOnlyInputSchema>

/** Inspection: Pending Additional Requirements (the ENP writes what is missing). */
export const RequestRequirementsInputSchema = id.extend({
	missing: required(2000, "Write what is missing"),
})

/** Principal: answer a requirements request or an Unable to Verify notice. */
export const SubmitAdditionalInfoInputSchema = id.extend({
	note: required(2000, "Describe what you are submitting"),
	fileObjectIds: z.array(z.string().trim().min(1)).max(5).default([]),
})
export type SubmitAdditionalInfoInput = z.input<typeof SubmitAdditionalInfoInputSchema>

export const ApproveInspectionInputSchema = id.extend({
	method: z.enum(INSPECTION_ARRANGEMENTS, { message: "Choose the inspection method" }),
	date: required(60, "Inspection date is required"),
	time: required(60, "Inspection time is required"),
	venueOrMeeting: required(500, "Venue or virtual meeting details are required"),
	authorizedRepresentative: text(200),
	approvedNature: z
		.array(z.enum(INSPECTION_NATURE_OPTIONS))
		.min(1, "Tick at least one approved item"),
	authorizedCopy: z.boolean().default(false),
	additionalDocuments: text(1000),
})
export type ApproveInspectionInput = z.input<typeof ApproveInspectionInputSchema>

export const DeclineInspectionInputSchema = id
	.extend({
		reasons: z.array(z.enum(INSPECTION_DENIAL_REASONS)).min(1, "Tick at least one reason"),
		reasonOther: text(500),
		explanation: required(2000, "Write the explanation of the decision"),
		reconsideration: text(1000),
	})
	.superRefine((v, ctx) => {
		if (v.reasons.includes("other") && !v.reasonOther.trim()) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Describe the other reason",
				path: ["reasonOther"],
			})
		}
	})
export type DeclineInspectionInput = z.input<typeof DeclineInspectionInputSchema>

/** Reproduction: return before acceptance (no Qredit, email only; RON-146 default Q3). */
export const ReturnReproductionInputSchema = id.extend({
	reason: required(1000, "Write a short reason"),
})

export const SendNotarialFeeQuoteInputSchema = id.extend({
	feePhp: z.number().int("Whole pesos only").min(1, "Enter the fee").max(1_000_000),
	notes: text(1000),
	paymentInstructions: required(
		1000,
		"Write how to pay (bank / e-wallet details and what reference to use)"
	),
})
export type SendNotarialFeeQuoteInput = z.input<typeof SendNotarialFeeQuoteInputSchema>

/** Principal: direct payment with a reference number and proof. */
export const SubmitNotarialPaymentInputSchema = id.extend({
	reference: required(200, "Enter the payment reference number"),
	proofFileObjectId: z.string().trim().min(1, "Attach the proof of payment"),
})
export type SubmitNotarialPaymentInput = z.input<typeof SubmitNotarialPaymentInputSchema>

export const ApproveReproductionInputSchema = id
	.extend({
		approvedItems: z
			.array(z.enum(REPRODUCTION_APPROVED_ITEMS))
			.min(1, "Tick at least one approved item"),
		releaseMode: z.enum(REPRODUCTION_RELEASE_MODES, { message: "Choose the release instructions" }),
		releaseOther: text(500),
	})
	.superRefine((v, ctx) => {
		if (v.releaseMode === "other" && !v.releaseOther.trim()) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Describe the other arrangement",
				path: ["releaseOther"],
			})
		}
	})
export type ApproveReproductionInput = z.input<typeof ApproveReproductionInputSchema>

export const UnableToVerifyInputSchema = id
	.extend({
		reasons: z.array(z.enum(UNABLE_TO_VERIFY_REASONS)).min(1, "Tick at least one reason"),
		reasonOther: text(500),
		additionalInformation: required(2000, "Write the additional information required"),
	})
	.superRefine((v, ctx) => {
		if (v.reasons.includes("other") && !v.reasonOther.trim()) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Describe the other reason",
				path: ["reasonOther"],
			})
		}
	})
export type UnableToVerifyInput = z.input<typeof UnableToVerifyInputSchema>

export const NotarialRecordRequestIdInputSchema = id

/** ENP list (originating ENP, or a secretary viewing for that ENP). */
export const ListNotarialRequestsForEnpInputSchema = z.object({
	enpUserId: z.string().min(1).optional(),
})

export const NotarialRecordRequestEnpSummarySchema = NotarialRecordRequestSummarySchema.extend({
	enbEntryNo: z.string(),
	dateOfNotarization: z.string(),
})
export type NotarialRecordRequestEnpSummary = z.infer<typeof NotarialRecordRequestEnpSummarySchema>

import { z } from "zod"

import { CtcRequestLetterInputSchema } from "../document-review-requests/ctc-decision.schema.js"

/**
 * RON-124 / RON-127 — Certified True Copy (CTC) request, v2.
 *
 * A signed-in principal requests a CTC of a record that already exists in the ENB. The request is
 * routed only to the ENP who notarized that record (the registry act's ENP). It is never offered
 * to the ENP pool.
 */

/** CTC lifecycle, stored on `document_review_requests.ctc_stage`. */
export const CtcStageEnum = z.enum([
	"received",
	"under_review",
	"approved_awaiting_payment",
	"denied",
	"paid_ready",
	"certified_released",
	/** RON-149: closed by cancel, quote decline, ENP close or expiry (not a denial). */
	"cancelled",
])

export type CtcStage = z.infer<typeof CtcStageEnum>

/** Status labels shown to the principal and the ENP. */
export const CTC_STAGE_LABELS: Record<CtcStage, string> = {
	received: "Received",
	under_review: "Under Review",
	approved_awaiting_payment: "Approved (Awaiting Payment)",
	denied: "Denied",
	paid_ready: "Paid / Ready for Certification",
	certified_released: "Certified / Released",
	cancelled: "Cancelled",
}

/** Electronic Notarization Facility named on every CTC letter and certificate. */
export const CTC_ENF_NAME = "Quanby Legal – Quanby Solutions, Inc."

export const CtcRecordRefSchema = z.object({
	appointmentId: z.string().uuid(),
	documentFileId: z.string().min(1),
})

export type CtcRecordRef = z.infer<typeof CtcRecordRefSchema>

/**
 * Letter fields the server fills from the chosen ENB record. The principal cannot change them;
 * the server overwrites whatever is submitted with these values.
 */
export const CtcRecordPrefillSchema = z.object({
	/** Upload supporting files for this ENP (`POST /v1/files/for-notary`). */
	enpUserId: z.string(),
	enpName: z.string(),
	dateOfNotarization: z.string(),
	commissionNo: z.string(),
	documentType: z.string(),
	principals: z.string(),
	enfName: z.string(),
	enbDocEntryNo: z.string(),
	/** Editable defaults from the principal's profile. */
	requestingPartyName: z.string(),
	address: z.string(),
	email: z.string(),
	contactNumber: z.string(),
})

export type CtcRecordPrefill = z.infer<typeof CtcRecordPrefillSchema>

/** Every letter field is required on submit; the e-signature is the last step of the form. */
export const CtcCompleteLetterInputSchema = CtcRequestLetterInputSchema.extend({
	enpName: z.string().trim().max(200),
	dateOfNotarization: z.string().trim().max(40),
	commissionNo: z.string().trim().max(100),
	documentType: z.string().trim().max(200),
	principals: z.string().trim().max(500),
	enfName: z.string().trim().max(200),
	enbDocEntryNo: z.string().trim().max(100),
	attachments: z.string().trim().min(1, "Describe the attachments").max(500),
	address: z.string().trim().min(1, "Address is required").max(300),
	email: z.string().trim().email("Enter a valid email").max(200),
	contactNumber: z.string().trim().min(1, "Contact number is required").max(50),
	signature: CtcRequestLetterInputSchema.shape.signature.extend({
		signatureType: z.enum(["drawn", "typed", "uploaded"], {
			message: "Draw, type or upload your e-signature",
		}),
	}),
})

export type CtcCompleteLetterInput = z.infer<typeof CtcCompleteLetterInputSchema>

export const CTC_VALID_ID_REQUIRED_MESSAGE = "Attach a valid ID."
export const CTC_AUTHORITY_REQUIRED_MESSAGE =
	"Attach proof of authority when acting for another person or organization."

/**
 * Required supporting uploads, for identity and record lookup only. Each id is a
 * `file_objects.id` from `POST /v1/files/for-notary` with the record's ENP.
 */
export const CtcSupportingFilesInputSchema = z
	.object({
		validIdFileObjectId: z.string().trim().min(1, CTC_VALID_ID_REQUIRED_MESSAGE),
		actingOnBehalf: z.boolean(),
		authorityFileObjectId: z.string().trim().min(1).nullish(),
		principalCopyFileObjectId: z.string().trim().min(1).nullish(),
	})
	.superRefine((value, ctx) => {
		if (value.actingOnBehalf && !value.authorityFileObjectId) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: CTC_AUTHORITY_REQUIRED_MESSAGE,
				path: ["authorityFileObjectId"],
			})
		}
	})

export type CtcSupportingFilesInput = z.infer<typeof CtcSupportingFilesInputSchema>

export const SubmitCtcRequestSchema = CtcRecordRefSchema.extend({
	letter: CtcCompleteLetterInputSchema,
	supportingFiles: CtcSupportingFilesInputSchema,
})

export type SubmitCtcRequest = z.infer<typeof SubmitCtcRequestSchema>

export const SubmitCtcRequestResultSchema = z.object({
	reviewRequestId: z.string(),
	referenceNo: z.string(),
	stage: CtcStageEnum,
})

export type SubmitCtcRequestResult = z.infer<typeof SubmitCtcRequestResultSchema>

/** Supporting files as stored and returned on a CTC review. */
export const CtcSupportingFilesSchema = z.object({
	validIdFileObjectId: z.string(),
	actingOnBehalf: z.boolean(),
	authorityFileObjectId: z.string().nullable(),
	principalCopyFileObjectId: z.string().nullable(),
})

/** RON-237: a released CTC on the record, whose certified copy the principal can download. */
export const SignedDocumentCtcReleaseSchema = z.object({
	reviewRequestId: z.string(),
	referenceNo: z.string(),
})

/**
 * The v2 CTC request shown on a signed document: the open one if any, else the latest
 * (RON-237: a principal may request a CTC of the same record any number of times, one open at a time).
 */
export const SignedDocumentCtcReviewSchema = z.object({
	reviewRequestId: z.string(),
	referenceNo: z.string(),
	stage: CtcStageEnum,
	requestedAt: z.string(),
	/** RON-154: why a denied request was denied (reason labels). */
	denialReason: z.string().nullable().optional(),
	/** RON-154: a denied request's official Denial letter can be opened. */
	denialLetterAvailable: z.boolean().optional(),
	/** RON-237: the latest released CTC on the record (may be this one), for its certified copy. */
	latestRelease: SignedDocumentCtcReleaseSchema.nullable().optional(),
})

export type SignedDocumentCtcReview = z.infer<typeof SignedDocumentCtcReviewSchema>

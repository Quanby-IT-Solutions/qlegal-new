import { z } from "zod"

import { NOTARIAL_RECORD_DOCUMENT_KINDS } from "./notarial-record-letters.js"
import {
	COMMUNICATION_METHODS,
	IDENTITY_VERIFICATION_OPTIONS,
	INSPECTION_ARRANGEMENTS,
	INSPECTION_NATURE_OPTIONS,
	INSPECTION_OUTCOMES,
	INSPECTION_PURPOSES,
	INSPECTION_SUPPORTING_DOCS,
	NOTARIAL_RECORD_REQUEST_KINDS,
	NOTARIZATION_MODES,
	REPRODUCTION_APPROVED_ITEMS,
	REPRODUCTION_PURPOSES,
	REPRODUCTION_RELEASE_MODES,
	REPRODUCTION_REQUEST_TYPES,
	REPRODUCTION_SUPPORTING_DOCS,
	REQUEST_ASSESSMENT_OPTIONS,
} from "./notarial-record-request.options.js"

/**
 * RON-144 / RON-145 — Inspection and Reproduction requests: API shapes.
 *
 * A signed-in principal requests an inspection or a reproduction of a record that already exists
 * in the ENB, from Notarized. The request goes only to the ENP who notarized that record.
 */

export const NOTARIAL_RECORD_REQUEST_STATUSES = [
	// both
	"received",
	"cancelled",
	// inspection (Template A)
	"under_review",
	"pending_requirements",
	"approved_scheduled",
	"declined",
	"completed",
	"no_show",
	// reproduction (Template B)
	"accepted",
	"awaiting_payment",
	"paid",
	"under_verification",
	"approved",
	"released",
	"unable_to_verify",
] as const
export type NotarialRecordRequestStatus = (typeof NOTARIAL_RECORD_REQUEST_STATUSES)[number]

export const NOTARIAL_RECORD_REQUEST_STATUS_LABELS: Record<NotarialRecordRequestStatus, string> = {
	received: "Received",
	cancelled: "Cancelled",
	under_review: "Under Review",
	pending_requirements: "Pending Additional Requirements",
	approved_scheduled: "Approved – Scheduled",
	declined: "Declined",
	completed: "Completed",
	no_show: "No-show",
	accepted: "Accepted",
	awaiting_payment: "Awaiting Payment",
	paid: "Paid",
	under_verification: "Under Verification",
	approved: "Approved",
	released: "Released",
	unable_to_verify: "Unable to Verify",
}

/** A request is closed in these statuses; a principal may then submit a new one. */
export const NOTARIAL_RECORD_REQUEST_CLOSED_STATUSES = [
	"cancelled",
	"declined",
	"completed",
	"no_show",
	"released",
] as const satisfies readonly NotarialRecordRequestStatus[]

export function isNotarialRecordRequestOpen(status: string): boolean {
	return !(NOTARIAL_RECORD_REQUEST_CLOSED_STATUSES as readonly string[]).includes(status)
}

/** RON-146: Accept on a reproduction debits 1 Qredit from the originating ENP. */
export const NOTARIAL_PROCESSING_INSUFFICIENT_QREDITS =
	"Accepting a reproduction request debits 1 Qredit (PHP 50) from your Qredit wallet. That Qredit is non-refundable. Add Qredits, then try again. The request was not accepted."
export const NOTARIAL_PROCESSING_POSTPAID_LIMIT =
	"Accepting this request would pass your postpaid Qredit limit. Buy Qredits or pay your open statement, then try again. The request was not accepted."

export const NotarialRecordRequestKindEnum = z.enum(NOTARIAL_RECORD_REQUEST_KINDS)
export const NotarialRecordRequestStatusEnum = z.enum(NOTARIAL_RECORD_REQUEST_STATUSES)
export const NotarizationModeEnum = z.enum(NOTARIZATION_MODES)
export const NotarialRecordDocumentKindEnum = z.enum(NOTARIAL_RECORD_DOCUMENT_KINDS)

export const NotarialRecordRefSchema = z.object({
	appointmentId: z.string().uuid(),
	documentFileId: z.string().min(1),
})
export type NotarialRecordRef = z.infer<typeof NotarialRecordRefSchema>

/** Record details the server fills from the ENB record (never taken from the client). */
export const NotarialRecordPrefillSchema = z.object({
	/** Upload supporting files for this ENP (`POST /v1/files/for-notary`). */
	enpUserId: z.string(),
	enpName: z.string(),
	enpAddress: z.string(),
	commissionNo: z.string(),
	enfName: z.string(),
	dateOfNotarization: z.string(),
	documentType: z.string(),
	documentTitle: z.string(),
	principals: z.string(),
	witnesses: z.string(),
	enbEntryNo: z.string(),
	mode: NotarizationModeEnum,
	/** Template B "THROUGH" mailbox (printed only). */
	throughEmail: z.string(),
	/** Editable defaults from the principal's profile. */
	requester: z.object({
		fullName: z.string(),
		address: z.string(),
		email: z.string(),
		contactNo: z.string(),
	}),
})
export type NotarialRecordPrefill = z.infer<typeof NotarialRecordPrefillSchema>

export const NOTARIAL_SIGNATURE_REQUIRED_MESSAGE = "Draw, type or upload your e-signature"
export const NOTARIAL_VALID_ID_REQUIRED_MESSAGE = "Attach a valid government-issued ID."
export const NOTARIAL_AUTHORITY_REQUIRED_MESSAGE =
	"Attach proof of authority (authorization letter or SPA) when acting for another person."

export const NotarialSignatureInputSchema = z.object({
	imageDataUrl: z
		.string()
		.regex(/^data:image\/(png|jpe?g);base64,[A-Za-z0-9+/=]+$/i, NOTARIAL_SIGNATURE_REQUIRED_MESSAGE)
		.max(2_000_000),
	signatureType: z.enum(["drawn", "typed", "uploaded"], {
		message: NOTARIAL_SIGNATURE_REQUIRED_MESSAGE,
	}),
})
export type NotarialSignatureInput = z.infer<typeof NotarialSignatureInputSchema>

/** Each id is a `file_objects.id` uploaded by the principal for the record's ENP. */
export const NotarialSupportingFilesInputSchema = z
	.object({
		validIdFileObjectId: z.string().trim().min(1, NOTARIAL_VALID_ID_REQUIRED_MESSAGE),
		actingOnBehalf: z.boolean(),
		authorityFileObjectId: z.string().trim().min(1).nullish(),
		otherFileObjectIds: z.array(z.string().trim().min(1)).max(5).default([]),
	})
	.superRefine((value, ctx) => {
		if (value.actingOnBehalf && !value.authorityFileObjectId) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: NOTARIAL_AUTHORITY_REQUIRED_MESSAGE,
				path: ["authorityFileObjectId"],
			})
		}
	})
export type NotarialSupportingFilesInput = z.input<typeof NotarialSupportingFilesInputSchema>

const text = (max: number) => z.string().trim().max(max).default("")
const required = (max: number, message: string) => z.string().trim().min(1, message).max(max)

/** Template A fields the principal fills. Section II (the record) is always server-filled. */
export const InspectionLetterInputSchema = z.object({
	dateOfRequest: required(40, "Date of request is required"),
	requester: z.object({
		fullName: required(200, "Full name is required"),
		position: text(200),
		company: text(200),
		address: required(300, "Complete address is required"),
		email: z.string().trim().email("Enter a valid email").max(200),
		contactNo: required(50, "Contact number is required"),
		governmentIdType: required(100, "Government-issued ID is required"),
		governmentIdNo: required(100, "ID number is required"),
		relationshipToPrincipal: text(200),
	}),
	nature: z.array(z.enum(INSPECTION_NATURE_OPTIONS)).min(1, "Tick at least one nature of request"),
	appointment: z.object({
		arrangement: z.enum(INSPECTION_ARRANGEMENTS, { message: "Choose the preferred arrangement" }),
		preferredDateTime: required(100, "Preferred date and time is required"),
		alternativeDateTime: text(100),
		preferredLocation: text(300),
		communication: z.array(z.enum(COMMUNICATION_METHODS)).default([]),
		communicationOther: text(200),
	}),
	purposes: z.array(z.enum(INSPECTION_PURPOSES)).min(1, "Tick at least one purpose"),
	purposeOther: text(300),
	purposeExplanation: required(2000, "Explain the purpose of the request"),
	supportingDocs: z.array(z.enum(INSPECTION_SUPPORTING_DOCS)).default([]),
	supportingDocsOther: text(300),
	declarationAccepted: z.literal(true, { message: "Accept the declaration" }),
	undertakingAccepted: z.literal(true, { message: "Accept the request and undertaking" }),
})
export type InspectionLetterInput = z.input<typeof InspectionLetterInputSchema>

export const SubmitInspectionRequestSchema = NotarialRecordRefSchema.extend({
	letter: InspectionLetterInputSchema,
	supportingFiles: NotarialSupportingFilesInputSchema,
	signature: NotarialSignatureInputSchema,
})
export type SubmitInspectionRequest = z.input<typeof SubmitInspectionRequestSchema>

/** Template B fields the principal fills. Section I (the record) is always server-filled. */
export const ReproductionLetterInputSchema = z.object({
	dateOfRequest: required(40, "Date of request is required"),
	requestingPartyName: required(200, "Name of requesting party is required"),
	requestTypes: z
		.array(z.enum(REPRODUCTION_REQUEST_TYPES))
		.min(1, "Tick at least one type of request"),
	requestTypeOther: text(300),
	purposes: z.array(z.enum(REPRODUCTION_PURPOSES)).min(1, "Tick at least one purpose"),
	purposeOther: text(300),
	purposeExplanation: text(2000),
	supportingDocs: z.array(z.enum(REPRODUCTION_SUPPORTING_DOCS)).default([]),
	supportingDocsOther: text(300),
	signatory: z.object({
		address: required(300, "Address is required"),
		email: z.string().trim().email("Enter a valid email").max(200),
		contactNumber: required(50, "Contact number is required"),
		relationshipToPrincipal: text(200),
	}),
	declarationAccepted: z.literal(true, { message: "Accept the declaration" }),
})
export type ReproductionLetterInput = z.input<typeof ReproductionLetterInputSchema>

export const SubmitReproductionRequestSchema = NotarialRecordRefSchema.extend({
	letter: ReproductionLetterInputSchema,
	supportingFiles: NotarialSupportingFilesInputSchema,
	signature: NotarialSignatureInputSchema,
})
export type SubmitReproductionRequest = z.input<typeof SubmitReproductionRequestSchema>

export const SubmitNotarialRecordRequestResultSchema = z.object({
	id: z.string(),
	kind: NotarialRecordRequestKindEnum,
	referenceNo: z.string(),
	status: NotarialRecordRequestStatusEnum,
})
export type SubmitNotarialRecordRequestResult = z.infer<
	typeof SubmitNotarialRecordRequestResultSchema
>

export const NotarialRecordRequestSummarySchema = z.object({
	id: z.string(),
	kind: NotarialRecordRequestKindEnum,
	referenceNo: z.string(),
	status: NotarialRecordRequestStatusEnum,
	registryActId: z.string(),
	appointmentId: z.string().nullable(),
	documentFileId: z.string(),
	documentTitle: z.string(),
	requesterName: z.string(),
	createdAt: z.string(),
	updatedAt: z.string(),
})
export type NotarialRecordRequestSummary = z.infer<typeof NotarialRecordRequestSummarySchema>

export const NotarialRecordRequestViewerRoleEnum = z.enum(["principal", "enp", "secretary"])
export type NotarialRecordRequestViewerRole = z.infer<typeof NotarialRecordRequestViewerRoleEnum>

/** Review state shown on the request page (principal, ENP, secretary). */
export const NotarialRecordReviewStateSchema = z.object({
	enpUseOnly: z
		.object({
			identityVerification: z.enum(IDENTITY_VERIFICATION_OPTIONS).nullable(),
			requestAssessment: z.enum(REQUEST_ASSESSMENT_OPTIONS).nullable(),
			confirmedArrangement: z.enum(INSPECTION_ARRANGEMENTS).nullable(),
			confirmedAppointment: z.string(),
			inspectionOutcome: z.enum(INSPECTION_OUTCOMES).nullable(),
			remarks: z.string(),
		})
		.nullable(),
	requirementsNote: z.string().nullable(),
	principalResponses: z.array(
		z.object({ at: z.string(), note: z.string(), fileObjectIds: z.array(z.string()) })
	),
	qreditCharged: z.boolean(),
	/** RON-147: schedule, attendance, the inspection entry, outcome and release. */
	fulfilment: z.object({
		schedule: z
			.object({
				method: z.enum(INSPECTION_ARRANGEMENTS).nullable(),
				date: z.string(),
				time: z.string(),
				venueOrMeeting: z.string(),
				authorizedRepresentative: z.string(),
				additionalDocuments: z.string(),
				rescheduled: z.boolean(),
			})
			.nullable(),
		approvedNature: z.array(z.enum(INSPECTION_NATURE_OPTIONS)),
		authorizedCopy: z.boolean(),
		attendanceConfirmedAt: z.string().nullable(),
		inspectionEntrySignedAt: z.string().nullable(),
		outcomeRecordedAt: z.string().nullable(),
		approvedItems: z.array(z.enum(REPRODUCTION_APPROVED_ITEMS)),
		releaseMode: z.enum(REPRODUCTION_RELEASE_MODES).nullable(),
		releaseInstructions: z.string(),
		releasedAt: z.string().nullable(),
	}),
	fee: z
		.object({
			feePhp: z.number(),
			notes: z.string(),
			paymentInstructions: z.string(),
			quotedAt: z.string(),
			paymentReference: z.string().nullable(),
			paymentProofFileObjectId: z.string().nullable(),
			paymentSubmittedAt: z.string().nullable(),
			paidAt: z.string().nullable(),
		})
		.nullable(),
})
export type NotarialRecordReviewState = z.infer<typeof NotarialRecordReviewStateSchema>

export const NotarialRecordRequestDetailSchema = NotarialRecordRequestSummarySchema.extend({
	viewerRole: NotarialRecordRequestViewerRoleEnum,
	/** The originating ENP (uploads for this request are made for this ENP). */
	enpUserId: z.string(),
	/** The letter fields as signed (signature image excluded; open the PDF for that). */
	letterFields: z.record(z.string(), z.unknown()),
	signedAt: z.string(),
	supportingFiles: z.object({
		validIdFileObjectId: z.string(),
		actingOnBehalf: z.boolean(),
		authorityFileObjectId: z.string().nullable(),
		otherFileObjectIds: z.array(z.string()),
	}),
	/** Documents that can be opened as PDFs right now. */
	availableDocuments: z.array(NotarialRecordDocumentKindEnum),
	history: z.array(
		z.object({
			at: z.string(),
			status: z.string(),
			note: z.string().nullable().optional(),
		})
	),
	/** RON-146: ENP review state (ENP-use-only block, requirements, Qredit, fee and payment). */
	review: NotarialRecordReviewStateSchema,
})
export type NotarialRecordRequestDetail = z.infer<typeof NotarialRecordRequestDetailSchema>

export const NotarialRecordRequestIdSchema = z.object({ id: z.string().min(1) })

export const GetNotarialRecordDocumentSchema = z.object({
	id: z.string().min(1),
	document: NotarialRecordDocumentKindEnum,
})

export const NotarialRecordDocumentPdfSchema = z.object({
	filename: z.string(),
	base64: z.string(),
})
export type NotarialRecordDocumentPdf = z.infer<typeof NotarialRecordDocumentPdfSchema>

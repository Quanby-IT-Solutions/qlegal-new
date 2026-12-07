import { z } from "zod"

import {
	NOTARIAL_AUTHORITY_REQUIRED_MESSAGE,
	NOTARIAL_VALID_ID_REQUIRED_MESSAGE,
	NotarialSignatureInputSchema,
} from "../notarial-record-requests/notarial-record-request.schema.js"

/**
 * Notarial Request (CTC first) — a signed-in client asks for a Certified True Copy of an
 * electronic notarization from the Notarial Request page. The client picks the ENP and types
 * the ENB entry number; the chosen ENP cross-checks it against their ENB and agrees or
 * disagrees (an agreement sets the processing fee the client pays NotarioPH); the super admin
 * gives the final decision and the release, and 1 Qredit is debited from the ENP for it. Separate from Upload Document for notarization and
 * from the RON-237 CTC that starts on Notarized.
 */

export const NOTARIAL_REQUEST_TYPES = ["ctc"] as const
export type NotarialRequestType = (typeof NOTARIAL_REQUEST_TYPES)[number]
export const NOTARIAL_REQUEST_TYPE_LABELS: Record<NotarialRequestType, string> = {
	ctc: "Certified True Copy (CTC)",
}

export const NOTARIAL_REQUEST_STATUSES = [
	"submitted",
	"enp_agreed_awaiting_payment",
	"payment_submitted",
	"paid_awaiting_admin",
	"enp_disagreed",
	"approved_released",
	"declined",
	"cancelled",
] as const
export type NotarialRequestStatus = (typeof NOTARIAL_REQUEST_STATUSES)[number]

export const NOTARIAL_REQUEST_STATUS_LABELS: Record<NotarialRequestStatus, string> = {
	submitted: "Submitted – awaiting ENP review",
	enp_agreed_awaiting_payment: "ENP agreed – awaiting payment",
	payment_submitted: "Payment submitted – awaiting confirmation",
	paid_awaiting_admin: "Paid – awaiting final approval",
	enp_disagreed: "ENP disagreed – awaiting final decision",
	approved_released: "Approved – released",
	declined: "Declined",
	cancelled: "Cancelled",
}

export const NOTARIAL_REQUEST_CLOSED_STATUSES = [
	"approved_released",
	"declined",
	"cancelled",
] as const satisfies readonly NotarialRequestStatus[]

export function isNotarialRequestOpen(status: string): boolean {
	return !(NOTARIAL_REQUEST_CLOSED_STATUSES as readonly string[]).includes(status)
}

// ── Fixed facility details and fees (CTC templates) ─────────────────────────────────────────

export const NOTARIAL_REQUEST_ENF_NAME = "Quanby Legal – Quanby Solutions, Inc."
export const NOTARIAL_REQUEST_CEO_NAME = "CRISMA MAXWELL"
export const NOTARIAL_REQUEST_CEO_EMAIL = "chrisma@quanbyit.com"
export const NOTARIAL_REQUEST_ACCOUNTING_EMAIL = "accounting@quanbyit.com"
export const NOTARIAL_REQUEST_WEBSITE = "www.quanbylegal.com"
export const NOTARIAL_REQUEST_PROCESSING_BUSINESS_DAYS = 14

/**
 * The processing fee is not fixed: the ENP types it (whole pesos) when they agree and may change
 * it while the request still awaits payment. The client pays that amount to NotarioPH,
 * non-refundable. It is stored in `fee_php` (0 until the ENP sets it).
 */
export const NOTARIAL_REQUEST_FEE_MIN_PHP = 1
export const NOTARIAL_REQUEST_FEE_MAX_PHP = 50_000
export const NOTARIAL_REQUEST_FEE_INVALID_MESSAGE =
	"Enter the processing fee in whole pesos, from PHP 1 to PHP 50,000"
export const NotarialRequestFeePhpSchema = z
	.number()
	.int(NOTARIAL_REQUEST_FEE_INVALID_MESSAGE)
	.min(NOTARIAL_REQUEST_FEE_MIN_PHP, NOTARIAL_REQUEST_FEE_INVALID_MESSAGE)
	.max(NOTARIAL_REQUEST_FEE_MAX_PHP, NOTARIAL_REQUEST_FEE_INVALID_MESSAGE)

/**
 * Qredits debited from the request's ENP when the super admin makes the final decision (approve
 * or decline), once per request. A Certified True Copy never needs eDST.
 */
export const NOTARIAL_REQUEST_ENP_DECISION_QREDITS = 1
export const NOTARIAL_REQUEST_ENP_QREDITS_REQUIRED_MESSAGE =
	"Each Notarial Request debits 1 Qredit from your Qredit wallet when the super admin makes the final decision. You need at least 1 Qredit available. Add Qredits, then try again. Your decision was not saved."
export const NOTARIAL_REQUEST_ENP_POSTPAID_LIMIT_MESSAGE =
	"The 1 Qredit debited for this Notarial Request would pass your postpaid Qredit limit. Buy Qredits or pay your open statement, then try again. Your decision was not saved."
export function notarialRequestAdminQreditsMessage(enpName: string, kind: "balance" | "postpaid") {
	const who = enpName.trim() || "The ENP"
	return kind === "postpaid"
		? `${who} is at their postpaid Qredit limit, so the 1 Qredit decision charge cannot be debited. Ask them to buy Qredits or pay their open statement, then try again. The request was not changed.`
		: `${who} does not have 1 Qredit available for the decision charge. Ask them to add Qredits, then try again. The request was not changed.`
}

// ── ENP verification results (Notice of Approval, section II / III) ─────────────────────────

export const NOTARIAL_CTC_COMMISSION_RESULTS = [
	"valid",
	"referred_to_ena",
	"not_established",
] as const
export type NotarialCtcCommissionResult = (typeof NOTARIAL_CTC_COMMISSION_RESULTS)[number]
export const NOTARIAL_CTC_COMMISSION_RESULT_LABELS: Record<NotarialCtcCommissionResult, string> = {
	valid:
		"The available records indicate that the identified Electronic Notary Public held a valid and subsisting electronic notarial commission on the date of notarization.",
	referred_to_ena:
		"The commission details have been referred to the Office of the Electronic Notary Administrator for official confirmation.",
	not_established:
		"The commission information could not be independently established from the records currently available to the Facility.",
}

export const NOTARIAL_CTC_RECORD_RESULTS = [
	"reflected",
	"enb_matched",
	"submitted_to_reporting",
] as const
export type NotarialCtcRecordResult = (typeof NOTARIAL_CTC_RECORD_RESULTS)[number]
export const NOTARIAL_CTC_RECORD_RESULT_LABELS: Record<NotarialCtcRecordResult, string> = {
	reflected:
		"The identified electronic notarization is reflected in the available electronic notarial records maintained by the Facility.",
	enb_matched:
		"The corresponding Electronic Notarial Book (ENB) entry has been located and matched with the transaction details provided.",
	submitted_to_reporting:
		"The electronic notarization record has been submitted to or reflected in the applicable official reporting records, subject to confirmation by the proper authority.",
}

export const NOTARIAL_CTC_RELEASE_ITEMS = [
	"notarized_document",
	"enb_entry",
	"transaction_record",
	"notarization_certificate",
	"other",
] as const
export type NotarialCtcReleaseItem = (typeof NOTARIAL_CTC_RELEASE_ITEMS)[number]
export const NOTARIAL_CTC_RELEASE_ITEM_LABELS: Record<NotarialCtcReleaseItem, string> = {
	notarized_document: "Copy of the electronically notarized document",
	enb_entry: "Copy of the relevant Electronic Notarial Book (ENB) entry",
	transaction_record: "Available electronic notarial transaction record",
	notarization_certificate: "Available electronic notarization certificate",
	other: "Other",
}

// ── Denial reasons (Notice of Declined Request, section II) ─────────────────────────────────

export const NOTARIAL_CTC_DENIAL_REASONS = [
	"insufficient_documents",
	"lack_of_authorization",
	"unverifiable_details",
	"no_matching_records",
	"restricted_information",
	"outside_authority",
	"other",
] as const
export type NotarialCtcDenialReason = (typeof NOTARIAL_CTC_DENIAL_REASONS)[number]
export const NOTARIAL_CTC_DENIAL_REASON_LABELS: Record<NotarialCtcDenialReason, string> = {
	insufficient_documents:
		"Insufficient Supporting Documents – The request does not contain sufficient documentation to establish the requesting party's identity, authority, or legitimate interest.",
	lack_of_authorization:
		"Lack of Authorization – The requesting party has not provided the necessary authorization or legal authority to access the requested electronic notarial records.",
	unverifiable_details:
		"Unverifiable Transaction Details – The information provided is insufficient to identify or locate the relevant electronic notarization or ENB entry.",
	no_matching_records:
		"No Matching Records Located – No corresponding record was located within the electronic notarial records currently accessible to the Facility based on the information provided. This does not, by itself, establish that the notarization did not occur.",
	restricted_information:
		"Restricted or Confidential Information – The requested records contain information that cannot be disclosed or reproduced without the required legal authority, consent, or compliance with applicable privacy and confidentiality requirements.",
	outside_authority:
		"Outside the Facility's Authority – The requested confirmation or certification must be obtained directly from the Supreme Court or the Office of the Electronic Notary Administrator.",
	other: "Other",
}

/** Short labels for chips and checklists in the app (the letters use the full text). */
export const NOTARIAL_CTC_DENIAL_REASON_SHORT_LABELS: Record<NotarialCtcDenialReason, string> = {
	insufficient_documents: "Insufficient supporting documents",
	lack_of_authorization: "Lack of authorization",
	unverifiable_details: "Unverifiable transaction details",
	no_matching_records: "No matching records located",
	restricted_information: "Restricted or confidential information",
	outside_authority: "Outside the Facility's authority",
	other: "Other",
}

// ── Documents ───────────────────────────────────────────────────────────────────────────────

export const NOTARIAL_REQUEST_DOCUMENT_KINDS = [
	"request_letter",
	"acknowledgment",
	"approval",
	"denial",
] as const
export type NotarialRequestDocumentKind = (typeof NOTARIAL_REQUEST_DOCUMENT_KINDS)[number]
export const NOTARIAL_REQUEST_DOCUMENT_LABELS: Record<NotarialRequestDocumentKind, string> = {
	request_letter: "Request letter",
	acknowledgment: "Acknowledgment and Notice of Processing",
	approval: "Notice of Approval",
	denial: "Notice of Declined Request",
}

// ── Inputs ──────────────────────────────────────────────────────────────────────────────────

const text = (max: number) => z.string().trim().max(max).default("")
const required = (max: number, message: string) => z.string().trim().min(1, message).max(max)

export const NOTARIAL_REQUEST_ENTRY_NOT_MATCHED_MESSAGE =
	"The ENB entry number does not match an entry in the chosen ENP's notarial book."

/** Record details the client may type from the letter, for the ENP to cross-check. */
export const NotarialCtcRequestRecordInputSchema = z.object({
	dateOfNotarization: text(60),
	documentType: text(200),
	principals: text(500),
	commissionNo: text(100),
})
export type NotarialCtcRequestRecordInput = z.input<typeof NotarialCtcRequestRecordInputSchema>

export const NotarialCtcRequestLetterInputSchema = z.object({
	dateOfRequest: required(40, "Date of request is required"),
	requestingPartyName: required(200, "Name of requesting party is required"),
	address: required(300, "Address is required"),
	email: z.string().trim().email("Enter a valid email").max(200),
	contactNumber: required(50, "Contact number is required"),
	purpose: required(1000, "State the purpose of the request"),
	attachmentsDescribed: text(500),
	record: NotarialCtcRequestRecordInputSchema,
})
export type NotarialCtcRequestLetterInput = z.input<typeof NotarialCtcRequestLetterInputSchema>

/** Each id is a `file_objects.id` the client uploaded for the chosen ENP. */
export const NotarialCtcRequestFilesInputSchema = z
	.object({
		validIdFileObjectId: z.string().trim().min(1, NOTARIAL_VALID_ID_REQUIRED_MESSAGE),
		actingOnBehalf: z.boolean(),
		authorityFileObjectId: z.string().trim().min(1).nullish(),
		/** Optional for now: the client's own copy of the notarized document. */
		notarizedDocumentFileObjectId: z.string().trim().min(1).nullish(),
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
export type NotarialCtcRequestFilesInput = z.input<typeof NotarialCtcRequestFilesInputSchema>

export const SubmitCtcNotarialRequestSchema = z.object({
	enpUserId: z.string().trim().min(1, "Choose the Electronic Notary Public"),
	entryNumber: z.string().trim().min(1, "Enter the ENB entry number").max(60),
	letter: NotarialCtcRequestLetterInputSchema,
	files: NotarialCtcRequestFilesInputSchema,
	signature: NotarialSignatureInputSchema,
})
export type SubmitCtcNotarialRequest = z.input<typeof SubmitCtcNotarialRequestSchema>

export const SubmitNotarialRequestResultSchema = z.object({
	id: z.string(),
	type: z.enum(NOTARIAL_REQUEST_TYPES),
	referenceNo: z.string(),
	status: z.enum(NOTARIAL_REQUEST_STATUSES),
})
export type SubmitNotarialRequestResult = z.infer<typeof SubmitNotarialRequestResultSchema>

export const NotarialRequestEntryMatchInputSchema = z.object({
	enpUserId: z.string().trim().min(1),
	entryNumber: z.string().trim().min(1).max(60),
})
export type NotarialRequestEntryMatchInput = z.infer<typeof NotarialRequestEntryMatchInputSchema>

/** Privacy: matched or not, nothing else (no principal, document type or dates). */
export const NotarialRequestEntryMatchResultSchema = z.object({ matched: z.boolean() }).strict()
export type NotarialRequestEntryMatchResult = z.infer<typeof NotarialRequestEntryMatchResultSchema>

export const ListNotarialRequestEnpsInputSchema = z.object({
	q: z.string().trim().max(100).optional(),
})
export const NotarialRequestEnpOptionSchema = z.object({
	userId: z.string(),
	name: z.string(),
	commissionNo: z.string(),
})
export type NotarialRequestEnpOption = z.infer<typeof NotarialRequestEnpOptionSchema>

export const NotarialRequestIdSchema = z.object({ id: z.string().min(1) })

export const NotarialCtcVerificationInputSchema = z.object({
	commissionResult: z.enum(NOTARIAL_CTC_COMMISSION_RESULTS, {
		message: "Choose the commission verification result",
	}),
	commissionValidFrom: text(40),
	commissionValidTo: text(40),
	recordResults: z
		.array(z.enum(NOTARIAL_CTC_RECORD_RESULTS))
		.min(1, "Tick at least one record verification result"),
	releaseItems: z
		.array(z.enum(NOTARIAL_CTC_RELEASE_ITEMS))
		.min(1, "Tick at least one record to release"),
	releaseOther: text(300),
})
export type NotarialCtcVerificationInput = z.input<typeof NotarialCtcVerificationInputSchema>

export const ENP_DECISION_NOTE_REQUIRED_MESSAGE = "Add a note for your decision"
export const ENP_AGREE_SIGNATURE_REQUIRED_MESSAGE =
	"Sign to agree: your e-signature goes on the Notice of Approval"
export const ENP_DISAGREE_REASON_REQUIRED_MESSAGE = "Tick at least one reason for disagreeing"

export const NotarialRequestEnpDecisionInputSchema = z
	.object({
		id: z.string().min(1),
		decision: z.enum(["agreed", "disagreed"]),
		note: required(2000, ENP_DECISION_NOTE_REQUIRED_MESSAGE),
		verification: NotarialCtcVerificationInputSchema.nullish(),
		/** The ENP's e-signature for the Notice of Approval; required to agree. */
		signature: NotarialSignatureInputSchema.nullish(),
		/** The processing fee (whole PHP) the client pays; required to agree. */
		feePhp: NotarialRequestFeePhpSchema.nullish(),
		reasons: z.array(z.enum(NOTARIAL_CTC_DENIAL_REASONS)).default([]),
		reasonOther: text(300),
	})
	.superRefine((value, ctx) => {
		if (value.decision === "agreed") {
			if (!value.verification) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					message: "Complete the verification results",
					path: ["verification"],
				})
			}
			if (!value.signature) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					message: ENP_AGREE_SIGNATURE_REQUIRED_MESSAGE,
					path: ["signature"],
				})
			}
			if (value.feePhp === null || value.feePhp === undefined) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					message: NOTARIAL_REQUEST_FEE_INVALID_MESSAGE,
					path: ["feePhp"],
				})
			}
			if (
				value.verification?.releaseItems?.includes("other") &&
				!value.verification.releaseOther?.trim()
			) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					message: "Describe the other record to release",
					path: ["verification", "releaseOther"],
				})
			}
			return
		}
		if (!value.reasons || value.reasons.length === 0) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: ENP_DISAGREE_REASON_REQUIRED_MESSAGE,
				path: ["reasons"],
			})
		}
		if (value.reasons?.includes("other") && !value.reasonOther?.trim()) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Describe the other reason",
				path: ["reasonOther"],
			})
		}
	})
export type NotarialRequestEnpDecisionInput = z.input<typeof NotarialRequestEnpDecisionInputSchema>

/** The ENP changes the processing fee while the request still awaits the client's payment. */
export const NotarialRequestEnpFeeInputSchema = z.object({
	id: z.string().min(1),
	feePhp: NotarialRequestFeePhpSchema,
})
export type NotarialRequestEnpFeeInput = z.input<typeof NotarialRequestEnpFeeInputSchema>

export const SubmitNotarialRequestPaymentInputSchema = z.object({
	id: z.string().min(1),
	reference: required(120, "Enter the payment reference number"),
	proofFileObjectId: z.string().trim().min(1, "Attach your proof of payment"),
})
export type SubmitNotarialRequestPaymentInput = z.input<
	typeof SubmitNotarialRequestPaymentInputSchema
>

export const AdminRejectNotarialRequestPaymentInputSchema = z.object({
	id: z.string().min(1),
	note: required(1000, "Say why the payment could not be confirmed"),
})

export const AdminApproveNotarialRequestInputSchema = z.object({
	id: z.string().min(1),
	modeOfRelease: required(200, "Enter the mode of release"),
	note: text(2000),
})
export type AdminApproveNotarialRequestInput = z.input<
	typeof AdminApproveNotarialRequestInputSchema
>

export const AdminDeclineNotarialRequestInputSchema = z
	.object({
		id: z.string().min(1),
		/** Empty = use the ENP's reasons (a disagreed request). Required when the ENP agreed. */
		reasons: z.array(z.enum(NOTARIAL_CTC_DENIAL_REASONS)).default([]),
		reasonOther: text(300),
		explanation: required(2000, "Add the explanation for the requesting party"),
		requirements: z.array(z.string().trim().min(1).max(300)).max(3).default([]),
	})
	.superRefine((value, ctx) => {
		if (value.reasons?.includes("other") && !value.reasonOther?.trim()) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Describe the other reason",
				path: ["reasonOther"],
			})
		}
	})
export type AdminDeclineNotarialRequestInput = z.input<
	typeof AdminDeclineNotarialRequestInputSchema
>

export const AdminListNotarialRequestsInputSchema = z.object({
	status: z.enum(NOTARIAL_REQUEST_STATUSES).optional(),
})

export const GetNotarialRequestDocumentSchema = z.object({
	id: z.string().min(1),
	document: z.enum(NOTARIAL_REQUEST_DOCUMENT_KINDS),
})
export const NotarialRequestDocumentPdfSchema = z.object({
	filename: z.string(),
	base64: z.string(),
})
export type NotarialRequestDocumentPdf = z.infer<typeof NotarialRequestDocumentPdfSchema>

// ── Outputs ─────────────────────────────────────────────────────────────────────────────────

export const NotarialRequestSummarySchema = z.object({
	id: z.string(),
	type: z.enum(NOTARIAL_REQUEST_TYPES),
	referenceNo: z.string(),
	status: z.enum(NOTARIAL_REQUEST_STATUSES),
	enpUserId: z.string(),
	enpName: z.string(),
	requesterName: z.string(),
	entryNumber: z.string(),
	enpDecision: z.enum(["agreed", "disagreed"]).nullable(),
	paidAt: z.string().nullable(),
	createdAt: z.string(),
	updatedAt: z.string(),
})
export type NotarialRequestSummary = z.infer<typeof NotarialRequestSummarySchema>

/** The request letter as the client e-signed it (record lines as the client typed them). */
export const NotarialCtcRequestLetterFieldsSchema = z.object({
	dateOfRequest: z.string(),
	requestingPartyName: z.string(),
	address: z.string(),
	email: z.string(),
	contactNumber: z.string(),
	purpose: z.string(),
	attachmentsDescribed: z.string(),
	enpName: z.string(),
	commissionNo: z.string(),
	dateOfNotarization: z.string(),
	documentType: z.string(),
	principals: z.string(),
	enfName: z.string(),
	enbEntryNo: z.string(),
})
export type NotarialCtcRequestLetterFields = z.infer<typeof NotarialCtcRequestLetterFieldsSchema>

/** The matched ENB entry, captured by the server. Never sent to the client viewer. */
export const NotarialRequestEnbEntrySchema = z.object({
	registryActId: z.string(),
	entryNumber: z.string(),
	actNumber: z.string(),
	bookNo: z.string().nullable(),
	pageNo: z.string().nullable(),
	actType: z.string(),
	title: z.string(),
	executedAt: z.string(),
	dateOfNotarization: z.string(),
	principals: z.string(),
	parties: z.array(z.object({ name: z.string(), role: z.string() })),
	completionStatus: z.string(),
	enpName: z.string(),
	commissionNo: z.string(),
	enpAddress: z.string(),
	enpEmail: z.string(),
	appointmentId: z.string().nullable(),
})
export type NotarialRequestEnbEntry = z.infer<typeof NotarialRequestEnbEntrySchema>

export const NotarialRequestDetailSchema = NotarialRequestSummarySchema.extend({
	viewerRole: z.enum(["client", "enp", "admin"]),
	letter: NotarialCtcRequestLetterFieldsSchema,
	signedAt: z.string(),
	/** The client's e-signature image as signed (data URL), for the letter preview. */
	signatureImageDataUrl: z.string().nullable(),
	files: z.object({
		validIdFileObjectId: z.string(),
		actingOnBehalf: z.boolean(),
		authorityFileObjectId: z.string().nullable(),
		notarizedDocumentFileObjectId: z.string().nullable(),
	}),
	enbEntry: NotarialRequestEnbEntrySchema.nullable(),
	enpReview: z
		.object({
			decision: z.enum(["agreed", "disagreed"]),
			note: z.string(),
			verification: NotarialCtcVerificationInputSchema.nullable(),
			reasons: z.array(z.enum(NOTARIAL_CTC_DENIAL_REASONS)),
			reasonOther: z.string(),
			decidedAt: z.string(),
		})
		.nullable(),
	/** The ENP-set processing fee the client pays (null until the ENP agrees). */
	fee: z.object({ feePhp: z.number().nullable() }),
	/**
	 * The 1 Qredit debited from the ENP at the super admin's final decision. Shown to the ENP and
	 * the super admin only (null for the client).
	 */
	qredit: z
		.object({
			qredits: z.number(),
			chargedAt: z.string().nullable(),
			outcome: z.enum(["approved", "declined"]).nullable(),
		})
		.nullable(),
	payment: z.object({
		reference: z.string().nullable(),
		proofFileObjectId: z.string().nullable(),
		submittedAt: z.string().nullable(),
		paidAt: z.string().nullable(),
		rejectedNote: z.string().nullable(),
	}),
	admin: z
		.object({
			decision: z.enum(["approved", "declined"]),
			note: z.string(),
			decidedAt: z.string(),
		})
		.nullable(),
	release: z
		.object({
			modeOfRelease: z.string(),
			dateOfRelease: z.string(),
			items: z.array(z.enum(NOTARIAL_CTC_RELEASE_ITEMS)),
			other: z.string(),
		})
		.nullable(),
	/** The sealed notarized document can be downloaded as the released copy. */
	releasedCopyAvailable: z.boolean(),
	availableDocuments: z.array(z.enum(NOTARIAL_REQUEST_DOCUMENT_KINDS)),
	history: z.array(z.object({ at: z.string(), status: z.string(), note: z.string().nullable() })),
})
export type NotarialRequestDetail = z.infer<typeof NotarialRequestDetailSchema>

/**
 * Loose comparison for the ENP's side-by-side match/mismatch hints (case, spacing and
 * punctuation ignored; one value containing the other counts as a match).
 */
export function notarialRequestFieldMatch(
	clientValue: string | null | undefined,
	enbValue: string | null | undefined
): "match" | "mismatch" | "not_given" {
	const norm = (v: string | null | undefined) =>
		(v ?? "")
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, " ")
			.trim()
	const a = norm(clientValue)
	if (!a) return "not_given"
	const b = norm(enbValue)
	if (!b) return "mismatch"
	return a === b || b.includes(a) || a.includes(b) ? "match" : "mismatch"
}

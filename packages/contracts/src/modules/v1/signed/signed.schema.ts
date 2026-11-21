import { z } from "zod"

import {
	AppointmentNotarizationTypeEnum,
	EsnappedInvoiceSummarySchema,
	MeetingFeeBreakdownSchema,
} from "../appointments/appointments.schema.js"
import { PaymentSettlementFieldsSchema } from "../payments/payments.schema.js"
import {
	CtcComplianceFormSchema,
	CtcPaymentMethodEnum,
	EnbAccessRequestOutcomeEnum,
	type CtcPaymentMethod,
} from "../registry/enb-compliance.schema.js"
import { PaymentIntentStatusEnum } from "../shared/enums.js"

export type { CtcPaymentMethod }

export const SignedDocumentCtcRequestSchema = z.object({
	id: z.string(),
	outcome: EnbAccessRequestOutcomeEnum,
	refusalReason: z.string().nullable(),
	requestedAt: z.string(),
	decidedAt: z.string().nullable(),
	requesterPaymentMethod: CtcPaymentMethodEnum.nullable().optional(),
	/** ENP-quoted fee in PHP when a quote has been sent. */
	quotedFeePhp: z.number().int().positive().nullable().optional(),
	quoteSentAt: z.string().nullable().optional(),
	/** True when client chose online payment and AltPayNet checkout is required. */
	paymentRequired: z.boolean().optional(),
	/** True when online payment has been confirmed. */
	paymentPaid: z.boolean().optional(),
	paymentStatus: PaymentIntentStatusEnum.nullable().optional(),
})

export const SignedDocumentVoidRequestStatusEnum = z.enum(["pending", "voided"])

export const SignedDocumentVoidRequestSchema = z.object({
	status: SignedDocumentVoidRequestStatusEnum,
	/** Client reason submitted with the void request. */
	reason: z.string(),
	requestedAt: z.string(),
	/** Optional client-supplied supporting PDF (`file_objects.id`). */
	attachmentFileId: z.string().nullable(),
	/** ENP-recorded void reason once the entry is marked void. */
	voidReason: z.string().nullable(),
})

export const SignedDocumentSchema = z.object({
	/** Stable key: `{appointmentId}:{documentFileId}` */
	id: z.string(),
	appointmentId: z.string(),
	documentFileId: z.string(),
	documentTitle: z.string(),
	documentType: z.string().nullable(),
	enpId: z.string(),
	enpName: z.string(),
	appointmentKind: z.enum(["standard", "quicksign"]),
	notarizationType: AppointmentNotarizationTypeEnum,
	completedAt: z.string(),
	/** Registry book/entry label for CTC compliance prefill (e.g. `Book 6 / Entry 103`). */
	registryEntryHint: z.string().nullable(),
	/** Linked notarial book entry id when available. */
	registryActId: z.string().nullable(),
	/**
	 * DocOnChain vault code of the sealed document, from its registry entry. The same code the
	 * seal's QR carries; clients use it to prefill Verify. Null until the entry records one.
	 */
	doconchainDocumentCode: z.string().nullable().optional(),
	/**
	 * QuickSign (qsign) seal verification code, `QS-XXXXX-XXXXX`, when this document was
	 * sealed on our own verify page. Keys the "Who can view" setting.
	 */
	qsignVerificationCode: z.string().nullable().optional(),
	/** Sealed notarized PDF open-password (from DocOnChain / QuickSign project). */
	documentPassword: z.string().nullable(),
	/** Latest certified true copy request for this document, if any. */
	ctcRequest: SignedDocumentCtcRequestSchema.nullable(),
	/** Client void request / ENP void status for this document's registry entry. */
	voidRequest: SignedDocumentVoidRequestSchema.nullable(),
	/**
	 * How this document appears for the current user.
	 * `owner` is the booking client. `invited_signer` is an assigned principal who
	 * was invited to sign this document. Witnesses are not included.
	 */
	viewerRelation: z.enum(["owner", "invited_signer"]),
})

export const RequestCertifiedTrueCopySchema = z.object({
	appointmentId: z.string().uuid(),
	documentFileId: z.string().min(1),
	requesterAddress: z.string().min(1).max(1000),
	signatureImageData: z
		.string()
		.min(32)
		.max(600_000)
		.refine(v => v.startsWith("data:image/"), "Signature image must be a data URL"),
	/** Requester-completed ENB compliance form (template fields). */
	enbCompliance: CtcComplianceFormSchema,
})

export const RequestVoidDocumentSchema = z.object({
	appointmentId: z.string().uuid(),
	documentFileId: z.string().min(1),
	reason: z.string().min(1, "Please provide a reason for the void request").max(2000),
	/** `fileObjectId` from `POST /v1/files/void-request-attachment`. */
	attachmentFileId: z.string().min(1).optional(),
})

export const CtcRequestIdSchema = z.object({
	requestId: z.string().min(1),
})

export const CtcPaymentStatusSchema = z.object({
	requestId: z.string(),
	required: z.boolean(),
	/** True until the ENP sends a fee quote; the e-invoice is issued after the quote. */
	quotePending: z.boolean().optional(),
	quotedFeePhp: z.number().int().positive().nullable().optional(),
	totalFeePhp: z.number().int().nonnegative(),
	breakdown: MeetingFeeBreakdownSchema,
	paid: z.boolean(),
	paymentIntentId: z.string().nullable(),
	status: PaymentIntentStatusEnum.nullable(),
	qrCode: z.string().nullable(),
	checkoutUrl: z.string().nullable(),
	paymentProvider: z.enum(["tlpe", "wallet", "esnapped"]).optional(),
	/** Present when the CTC fee is billed through an e-Snapped e-invoice. */
	einvoice: EsnappedInvoiceSummarySchema.nullable().optional(),
	/** True when CTC fees are paid through e-Snapped e-invoices. */
	einvoiceEnabled: z.boolean().optional(),
	tlpeTestMode: z.boolean().optional(),
	selectedPaymentBrand: z.string().nullable().optional(),
	...PaymentSettlementFieldsSchema.shape,
})

export const CreateCtcPaymentResultSchema = CtcPaymentStatusSchema.extend({
	paymentIntentId: z.string(),
	status: PaymentIntentStatusEnum,
})

export const CreateCtcPaymentInputSchema = CtcRequestIdSchema.extend({
	paymentOptionCode: z.string().min(1).optional(),
})

export type SignedDocument = z.infer<typeof SignedDocumentSchema>
export type SignedDocumentCtcRequest = z.infer<typeof SignedDocumentCtcRequestSchema>
export type SignedDocumentVoidRequest = z.infer<typeof SignedDocumentVoidRequestSchema>
export type RequestCertifiedTrueCopy = z.infer<typeof RequestCertifiedTrueCopySchema>
export type RequestVoidDocument = z.infer<typeof RequestVoidDocumentSchema>
export type CtcPaymentStatus = z.infer<typeof CtcPaymentStatusSchema>
export type CreateCtcPaymentResult = z.infer<typeof CreateCtcPaymentResultSchema>

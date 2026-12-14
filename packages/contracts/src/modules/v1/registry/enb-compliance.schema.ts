import { z } from "zod"

import { EnbEntrySchema } from "../compliance-audit/compliance-audit.schema.js"
import { ActTypeEnum, PaymentIntentStatusEnum } from "../shared/enums.js"
import { isNotarialPrincipalRole } from "../shared/notarial-party-role.js"
import { TimestampFields } from "../shared/schemas.js"

export const RegistryCompletionStatusEnum = z.enum(["completed", "incomplete", "void"])

export const EnbAccessRequestTypeEnum = z.enum(["inspect", "copy", "disposal"])

export const EnbAccessRequestOutcomeEnum = z.enum(["pending", "granted", "refused"])

export const EnbAccessRequestModeEnum = z.enum(["physical", "virtual"])

export const ProtestNoticeSchema = z.object({
	toWhom: z.string().min(1),
	manner: z.string().min(1),
	whereMade: z.string().min(1),
	whenDirected: z.string().min(1),
	whereDirected: z.string().min(1),
})

export const ProtestProceedingsSchema = z.object({
	registryActId: z.string(),
	demandBy: z.string().nullable(),
	demandWhen: z.string().nullable(),
	demandWhere: z.string().nullable(),
	sumDemanded: z.string().nullable(),
	presented: z.boolean().nullable(),
	presentationNotes: z.string().nullable(),
	notices: z.array(ProtestNoticeSchema),
	otherFacts: z.string().nullable(),
	...TimestampFields,
})

export const UpsertProtestProceedingsSchema = z.object({
	registryActId: z.string().min(1),
	demandBy: z.string().max(500).optional(),
	demandWhen: z.string().max(500).optional(),
	demandWhere: z.string().max(500).optional(),
	sumDemanded: z.string().max(200).optional(),
	presented: z.boolean().optional(),
	presentationNotes: z.string().max(2000).optional(),
	notices: z.array(ProtestNoticeSchema).default([]),
	otherFacts: z.string().max(5000).optional(),
	/** Enterprise secretary: target ENP whose book this protest belongs to. */
	actingEnpUserId: z.string().min(1).optional(),
})

export const RecordIncompleteActSchema = z
	.object({
		title: z.string().min(1).max(500),
		actType: ActTypeEnum.default("other"),
		parties: z.array(z.object({ name: z.string().min(1).max(255), role: z.string().min(1).max(120) })),
		executedAt: z.string().optional(),
		appointmentId: z.string().min(1).optional(),
		incompleteReason: z.string().min(1).max(2000),
		incompleteCircumstances: z.string().min(1).max(5000),
		/** Enterprise secretary: target ENP whose book receives the incomplete act. */
		actingEnpUserId: z.string().min(1).optional(),
	})
	.refine(
		data =>
			data.parties.some(party => {
				const name = party.name.trim()
				if (!name || name.toLowerCase() === "pending") return false
				return isNotarialPrincipalRole(party.role)
			}),
		{
			message: "At least one principal name is required before recording an incomplete act",
			path: ["parties"],
		}
	)

export const CtcPaymentMethodEnum = z.enum(["cash", "online"])

export type CtcPaymentMethod = z.infer<typeof CtcPaymentMethodEnum>

/** ENP compliance form completed before granting a certified true copy. */
export const CtcComplianceFormSchema = z
	.object({
		requestingPartyIdentityCheck: z.string().min(1).max(500),
		notarialActDate: z.string().min(1).max(100),
		documentType: z.string().min(1).max(500),
		principalNames: z.string().min(1).max(2000),
		witnessNames: z.string().max(2000).optional(),
		purposeOfRequest: z.string().min(1).max(2000),
		entryRequested: z.string().min(1).max(200),
		lawEnforcementCourtOrderAttached: z.boolean(),
		lawEnforcementNotes: z.string().max(2000).optional(),
		paymentMethod: CtcPaymentMethodEnum,
	})
	.refine(
		data => !data.lawEnforcementCourtOrderAttached || Boolean(data.lawEnforcementNotes?.trim()),
		{
			message: "Describe the attached court order when the requesting party is law enforcement",
			path: ["lawEnforcementNotes"],
		}
	)

export const CreateEnbAccessRequestSchema = z.object({
	registryActId: z.string().min(1).optional(),
	bookNo: z.string().max(50).optional(),
	requestType: EnbAccessRequestTypeEnum,
	requesterName: z.string().min(1).max(300),
	requesterAddress: z.string().min(1).max(1000),
	lawfulPurpose: z.string().min(1).max(2000),
	/** Evidence of identity for the requesting party (optional file upload). */
	identityEvidenceFileObjectId: z.string().min(1).optional(),
	/** Uploaded e-signature image or capture reference (optional). */
	requesterSignatureFileObjectId: z.string().min(1).optional(),
	/** PNG data URL from an in-app signature pad. */
	requesterSignatureImageData: z
		.string()
		.min(32)
		.max(600_000)
		.refine(v => v.startsWith("data:image/"), "Signature image must be a data URL"),
	/** Compliance fields mirroring the ENB access form template (includes payment method). */
	enbCompliance: CtcComplianceFormSchema,
	/** Enterprise secretary: target ENP whose book the request is logged against. */
	actingEnpUserId: z.string().min(1).optional(),
})

/** Validate a notarial book entry before a virtual inspect/copy request (Rule 24-10-14-SC c). */
export const LookupEnbEntryForAccessSchema = z.object({
	enpUserId: z.string().min(1),
	bookNo: z.string().min(1).max(50),
	entryNumber: z.string().min(1).max(80).optional(),
})

export const EnbEntryLookupResultSchema = z.object({
	registryActId: z.string().nullable(),
	entryNumber: z.string().nullable(),
	bookNo: z.string(),
	pageNo: z.string().nullable(),
	title: z.string().nullable(),
	enpName: z.string(),
	actType: z.string().nullable(),
	executedAt: z.string().nullable(),
})

/** Inspect/copy request through the ENF (any authenticated requester). */
export const SubmitVirtualEnbAccessRequestSchema = z
	.object({
		enpUserId: z.string().min(1),
		registryActId: z.string().min(1).optional(),
		bookNo: z.string().min(1).max(50).optional(),
		entryNumber: z.string().min(1).max(80).optional(),
		requestType: EnbAccessRequestTypeEnum,
		requestMode: EnbAccessRequestModeEnum.default("virtual"),
		requesterName: z.string().min(1).max(300),
		requesterAddress: z.string().min(1).max(1000),
		lawfulPurpose: z.string().min(3).max(2000),
		/** Evidence of identity for the requesting party (required). */
		identityEvidenceFileObjectId: z.string().min(1).optional(),
		signatureImageData: z
			.string()
			.min(32)
			.max(600_000)
			.refine(v => v.startsWith("data:image/"), "Signature image must be a data URL"),
		/** Compliance fields mirroring the ENB access form template (includes payment method). */
		enbCompliance: CtcComplianceFormSchema,
	})
	.refine(
		data =>
			Boolean(data.registryActId?.trim()) ||
			Boolean(data.bookNo?.trim() && data.entryNumber?.trim()) ||
			Boolean(data.bookNo?.trim() && !data.entryNumber?.trim()),
		{
			message:
				"Provide a registry entry (book + entry number) or a book number for book-level access",
		}
	)
	.refine(data => data.requestMode !== "physical" || data.enbCompliance.paymentMethod === "cash", {
		message: "Physical ENB access requests must use cash payment",
		path: ["enbCompliance", "paymentMethod"],
	})

export const GrantedEnbScopedEntrySchema = z.object({
	requestId: z.string(),
	requestType: EnbAccessRequestTypeEnum,
	bookNo: z.string().nullable(),
	entries: z.array(
		z.object({
			registryActId: z.string(),
			entryNumber: z.string().nullable(),
			bookNo: z.string().nullable(),
			pageNo: z.string().nullable(),
			title: z.string(),
			actType: z.string(),
			parties: z.array(z.object({ name: z.string(), role: z.string() })),
			executedAt: z.string(),
			hasDocument: z.boolean(),
		})
	),
})

export const DecideEnbAccessRequestSchema = z
	.object({
		id: z.string().min(1),
		outcome: z.enum(["granted", "refused"]),
		refusalReason: z.string().max(2000).optional(),
		ctcCompliance: CtcComplianceFormSchema.optional(),
		enpSignatureImageData: z
			.string()
			.min(32)
			.max(600_000)
			.refine(v => v.startsWith("data:image/"), "Signature image must be a data URL")
			.optional(),
		/** Enterprise secretary: target ENP who owns the request. */
		actingEnpUserId: z.string().min(1).optional(),
	})
	.refine(data => data.outcome === "refused" || Boolean(data.enpSignatureImageData?.trim()), {
		message: "Electronic Notary Public signature is required when granting ENB access",
		path: ["enpSignatureImageData"],
	})

/** ENP quote for a principal certified true copy request. */
export const SendCtcQuoteSchema = z.object({
	id: z.string().min(1),
	feePhp: z.number().int().positive().max(1_000_000),
	/** Enterprise secretary: target ENP who owns the request. */
	actingEnpUserId: z.string().min(1).optional(),
})

export const EnbAccessRequestSchema = z.object({
	id: z.string(),
	enpUserId: z.string(),
	registryActId: z.string().nullable(),
	bookNo: z.string().nullable(),
	requestType: EnbAccessRequestTypeEnum,
	requestMode: EnbAccessRequestModeEnum.nullable().optional(),
	certifiedTrueCopy: z.boolean().default(false),
	requesterUserId: z.string().nullable(),
	appointmentId: z.string().nullable(),
	documentFileObjectId: z.string().nullable(),
	requesterName: z.string(),
	requesterAddress: z.string(),
	lawfulPurpose: z.string(),
	requesterSignatureImageData: z.string().nullable(),
	requesterSignatureFileObjectId: z.string().nullable(),
	identityEvidenceFileObjectId: z.string().nullable(),
	/** ENB access compliance form fields at request time. */
	enbComplianceForm: CtcComplianceFormSchema.nullable().optional(),
	requesterPaymentMethod: CtcPaymentMethodEnum.nullable().optional(),
	/** ENP-quoted CTC fee in PHP (null until quote is sent). */
	quotedFeePhp: z.number().int().positive().nullable().optional(),
	quoteSentAt: z.string().nullable().optional(),
	paymentIntentId: z.string().nullable().optional(),
	ctcPaymentStatus: PaymentIntentStatusEnum.nullable().optional(),
	outcome: EnbAccessRequestOutcomeEnum,
	refusalReason: z.string().nullable(),
	enpSignatureImageData: z.string().nullable(),
	ctcComplianceForm: CtcComplianceFormSchema.nullable(),
	requestedAt: z.string(),
	decidedAt: z.string().nullable(),
	registryActTitle: z.string().nullable(),
	entryNumber: z.string().nullable(),
	...TimestampFields,
})

/** Principal read-only ENB view after a granted virtual inspect/copy request. */
export const ViewGrantedEnbInputSchema = z.object({
	requestId: z.string().min(1),
	limit: z.coerce.number().int().min(1).max(50).default(20),
	offset: z.coerce.number().int().min(0).default(0),
})

export const ViewGrantedEnbResultSchema = z.object({
	requestId: z.string(),
	requestType: EnbAccessRequestTypeEnum,
	grantedAt: z.string(),
	scope: z.enum(["book", "entry"]),
	entryNumber: z.string().nullable(),
	enpUserId: z.string(),
	enpName: z.string(),
	bookNo: z.string(),
	actCount: z.number().int(),
	firstActAt: z.string().nullable(),
	lastActAt: z.string().nullable(),
	entries: z.array(EnbEntrySchema),
})

export type ProtestProceedings = z.infer<typeof ProtestProceedingsSchema>
export type UpsertProtestProceedings = z.infer<typeof UpsertProtestProceedingsSchema>
export type RecordIncompleteAct = z.infer<typeof RecordIncompleteActSchema>
export type CreateEnbAccessRequest = z.infer<typeof CreateEnbAccessRequestSchema>
export type CtcComplianceForm = z.infer<typeof CtcComplianceFormSchema>
export type DecideEnbAccessRequest = z.infer<typeof DecideEnbAccessRequestSchema>
export type SendCtcQuote = z.infer<typeof SendCtcQuoteSchema>
export type EnbAccessRequest = z.infer<typeof EnbAccessRequestSchema>
export type LookupEnbEntryForAccess = z.infer<typeof LookupEnbEntryForAccessSchema>
export type EnbEntryLookupResult = z.infer<typeof EnbEntryLookupResultSchema>
export type SubmitVirtualEnbAccessRequest = z.infer<typeof SubmitVirtualEnbAccessRequestSchema>
export type GrantedEnbScopedEntry = z.infer<typeof GrantedEnbScopedEntrySchema>
export type ViewGrantedEnbInput = z.infer<typeof ViewGrantedEnbInputSchema>
export type ViewGrantedEnbResult = z.infer<typeof ViewGrantedEnbResultSchema>

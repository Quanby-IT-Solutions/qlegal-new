import { z } from "zod"

import { EnpVatRegistrationTypeSchema } from "../auth-profile/enp-tax-registration.js"
import { EnterpriseStatusSchema, EnterpriseTagSchema } from "../enterprises/enterprises.schema.js"
import { AccountRoleBadgeEnum, AccountTierEnum, ScCommissionStatusEnum } from "../shared/enums.js"

/** Philippine VAT rate returned when `vatRegistrationType` is `vat`. */
export const ENP_VAT_RATE = 0.12 as const

/** DB-native ENP certificate status (distinct from admin UI CertificateStatusEnum). */
export const IntegrationEnpCertificateStatusEnum = z.enum(["none", "certified", "revoked"])

/** DB-native ENP identity status. */
export const IntegrationEnpIdentityStatusEnum = z.enum([
	"unverified",
	"pending",
	"verified",
	"failed",
])

export const IntegrationEnpGovernmentIdExpiryKindEnum = z.enum(["dated", "none", "unknown"])

export const IntegrationSubOrgKindEnum = z.enum(["personal", "firm"])

/** Superadmin review state on lawyer verification and the commission certificate. */
export const IntegrationEnpReviewStatusEnum = z.enum(["none", "pending", "approved", "rejected"])

/**
 * Commission certificate status for integrations. Split from the shared review enum (T-007) so
 * `revoked` reaches integrations without widening `lawyerVerificationStatus`.
 */
export const IntegrationCommissionCertificateStatusEnum = z.enum([
	"none",
	"pending",
	"approved",
	"rejected",
	"revoked",
])

/**
 * Firm the account belongs to.
 * Resolved from `firm_sub_org_id`, or from `sub_org_id` when that org is itself a firm.
 */
export const IntegrationFirmSubOrgSchema = z.object({
	id: z.string().min(1),
	kind: IntegrationSubOrgKindEnum,
	enterpriseTag: EnterpriseTagSchema.nullable(),
	parentId: z.string().min(1).nullable(),
	status: EnterpriseStatusSchema,
})

const IsoDateTimeSchema = z.string().datetime({ offset: true })

export const IntegrationEnpProfileSchema = z.object({
	id: z.string().min(1),
	email: z.string().email(),
	isActive: z.boolean(),
	userCreatedAt: IsoDateTimeSchema,
	userUpdatedAt: IsoDateTimeSchema,

	prefix: z.string().nullable(),
	firstName: z.string(),
	middleName: z.string(),
	lastName: z.string(),
	suffix: z.string().nullable(),
	phoneE164: z.string().nullable(),

	rollNo: z.string().nullable(),
	rollDate: IsoDateTimeSchema.nullable(),
	npnCommissionNo: z.string().nullable(),
	commissionValidUntil: IsoDateTimeSchema.nullable(),
	scCommissionStatus: ScCommissionStatusEnum.nullable(),
	scCommissionStatusSyncedAt: IsoDateTimeSchema.nullable(),
	scCommissionStatusAdminOverride: z.boolean(),

	ptrNo: z.string().nullable(),
	ptrLocation: z.string().nullable(),
	ptrDate: IsoDateTimeSchema.nullable(),
	ibpNo: z.string().nullable(),
	ibpDate: z.string().nullable(),
	mcleNo: z.string().nullable(),
	mclePeriod: z.string().nullable(),
	mcleDate: IsoDateTimeSchema.nullable(),

	notaryAddress: z.string().nullable(),
	homeStreet: z.string().nullable(),
	barangay: z.string().nullable(),
	cityProvince: z.string().nullable(),

	identityStatus: IntegrationEnpIdentityStatusEnum,
	identityVerifiedAt: IsoDateTimeSchema.nullable(),
	identityLastExpiredAt: IsoDateTimeSchema.nullable(),
	governmentIdValidUntil: IsoDateTimeSchema.nullable(),
	governmentIdType: z.string().nullable(),
	governmentIdExpiryKind: IntegrationEnpGovernmentIdExpiryKindEnum,

	certificateStatus: IntegrationEnpCertificateStatusEnum,
	certificateId: z.string().nullable(),
	certificateFileObjectId: z.string().nullable(),
	retakeCount: z.number().int().nonnegative(),
	courseCompletedAt: IsoDateTimeSchema.nullable(),
	kycSkippedAt: IsoDateTimeSchema.nullable(),

	directoryBaseFeePhp: z.number().int().nonnegative(),
	directorySpecializations: z.array(z.string()),
	directoryOfferedModes: z.array(z.string()),

	subOrgId: z.string().min(1),
	subOrgName: z.string(),
	subOrgKind: IntegrationSubOrgKindEnum,
	subOrgJoinedAt: IsoDateTimeSchema,

	onboardingPartnerId: z.string().nullable(),
	onboardingPartnerLocked: z.boolean(),
	tokenPurchaseSupplementAcknowledgedAt: IsoDateTimeSchema.nullable(),

	profileCreatedAt: IsoDateTimeSchema,
	profileUpdatedAt: IsoDateTimeSchema,

	/** Client, lawyer, or ENP classification for billing. */
	accountRoleBadge: AccountRoleBadgeEnum,
	/** Superadmin review of the commission certificate. */
	commissionCertificateStatus: IntegrationCommissionCertificateStatusEnum,
	/** Superadmin review of lawyer credentials. */
	lawyerVerificationStatus: IntegrationEnpReviewStatusEnum,
	/** Admin-assigned account tier. */
	accountTier: AccountTierEnum,
	/** Firm membership, or null when the account is not in a firm. */
	firmSubOrg: IntegrationFirmSubOrgSchema.nullable(),
})

export const ListIntegrationEnpsInputSchema = z.object({
	page: z.coerce.number().int().min(0).optional().default(0),
	limit: z.coerce.number().int().min(1).max(100).optional().default(20),
	search: z.string().trim().max(200).optional(),
	certificateStatus: IntegrationEnpCertificateStatusEnum.optional(),
	scCommissionStatus: ScCommissionStatusEnum.optional(),
	subOrgId: z.string().min(1).optional(),
	city: z.string().trim().max(200).optional(),
	includeDeleted: z.coerce.boolean().optional().default(false),
})

export const ListIntegrationEnpsResultSchema = z.object({
	items: z.array(IntegrationEnpProfileSchema),
	total: z.number().int().nonnegative(),
	page: z.number().int().min(0),
	limit: z.number().int().min(1).max(100),
})

export const GetIntegrationEnpInputSchema = z.object({
	id: z.string().min(1),
})

/** `users.platform_role`. ENP and client are profile roles, not this column. */
export const IntegrationPlatformRoleEnum = z.enum([
	"none",
	"admin",
	"super_admin",
	"sub_org_admin",
	"secretary",
	"warehouse",
	"accounting",
	"sales",
])

/** Why a user with no ENP profile is on the enterprise-client list. */
export const IntegrationEnterpriseClientRelationEnum = z.enum([
	"client",
	"sub_org_admin",
	"tier_only",
])

/** Firm org attached to an enterprise client or firm admin. */
export const IntegrationEnterpriseOrgSchema = z.object({
	id: z.string().min(1),
	name: z.string(),
	kind: IntegrationSubOrgKindEnum,
	enterpriseTag: EnterpriseTagSchema.nullable(),
	parentId: z.string().min(1).nullable(),
	status: EnterpriseStatusSchema,
})

export const IntegrationEnterpriseClientSchema = z.object({
	id: z.string().min(1),
	name: z.string(),
	email: z.string().email(),
	/** Always `client` here: these users have no ENP profile. */
	accountRoleBadge: AccountRoleBadgeEnum,
	accountTier: AccountTierEnum,
	platformRole: IntegrationPlatformRoleEnum,
	enterpriseOrg: IntegrationEnterpriseOrgSchema.nullable(),
	relation: IntegrationEnterpriseClientRelationEnum,
})

export const ListIntegrationEnterpriseClientsInputSchema = z.object({
	page: z.coerce.number().int().min(0).optional().default(0),
	limit: z.coerce.number().int().min(1).max(100).optional().default(20),
	search: z.string().trim().max(200).optional(),
})

export const ListIntegrationEnterpriseClientsResultSchema = z.object({
	items: z.array(IntegrationEnterpriseClientSchema),
	total: z.number().int().nonnegative(),
	page: z.number().int().min(0),
	limit: z.number().int().min(1).max(100),
})

export const GetIntegrationEnterpriseClientInputSchema = z.object({
	id: z.string().min(1),
})

/** What a Qredit charge was for: IEN / REN / hybrid notarization, consultation, hearing, KYC, or other. */
export const IntegrationQreditServiceEnum = z.enum([
	"IEN",
	"REN",
	"HYBRID",
	"CONSULTATION",
	"COMMISSION_HEARING",
	"KYC",
	"OTHER",
])

/** Query-string boolean: only `true` / `"true"` enable it (`z.coerce.boolean` treats "false" as true). */
const QueryBooleanSchema = z
	.union([z.boolean(), z.enum(["true", "false"])])
	.optional()
	.transform(value => value === true || value === "true")

const QreditUsagePeriodInputSchema = z.object({
	/** Inclusive start of the period, matched against each charge's `billableAt`. */
	from: IsoDateTimeSchema,
	/** Exclusive end of the period, matched against each charge's `billableAt`. */
	to: IsoDateTimeSchema,
	/** Only this ENP (user id). */
	enpId: z.string().min(1).optional(),
	/** Only charges made in this workspace or any of its child enterprises. */
	subOrgId: z.string().min(1).optional(),
	/**
	 * Include charges on sessions that have not ended: cancelled, declined, or still upcoming
	 * (e.g. a REN reschedule fee). Off by default so billing only counts sessions that went through.
	 */
	includeUnfinished: QueryBooleanSchema,
})

const periodIsOrdered = (input: { from: string; to: string }) =>
	new Date(input.from) < new Date(input.to)
const PERIOD_ORDER_ERROR = { message: "`from` must be before `to`", path: ["to"] }

export const IntegrationQreditUsageEnpSchema = z.object({
	id: z.string().min(1),
	name: z.string(),
	email: z.string().email(),
	rollNo: z.string().nullable(),
})

export const IntegrationQreditUsageAppointmentSchema = z.object({
	id: z.string().min(1),
	title: z.string().nullable(),
	status: z.string(),
	/** Session date and time. */
	scheduledAt: IsoDateTimeSchema,
	durationMinutes: z.number().int().nullable(),
	/** When document signing finished; null for consultations or unfinished sessions. */
	completedAt: IsoDateTimeSchema.nullable(),
	sessionMode: z.enum(["remote", "in_person", "hybrid"]),
	purpose: z.enum(["notarization", "consultation"]),
	notarizationType: z.string(),
	signerCount: z.number().int().nullable(),
	/** The client who booked the session. */
	client: z.object({ id: z.string().min(1), name: z.string(), email: z.string() }).nullable(),
})

/** Whether a charge counts toward billing, and why not when it does not. */
export const IntegrationQreditUsageBillingSchema = z.object({
	/** True for ended sessions and for charges with no session. */
	billable: z.boolean(),
	/** Session status that keeps this charge off the bill; null when billable. */
	excludedReason: z.string().nullable(),
})

/** Why a session was cancelled or declined; null on any other session. */
export const IntegrationQreditUsageCancellationSchema = z.object({
	cancelledBy: z.enum(["client", "enp"]).nullable(),
	reasonCode: z.string().nullable(),
	reason: z.string().nullable(),
})

/** Client payments on the charged session, net of refunds. Reporting only: never changes `billing`. */
export const IntegrationQreditUsagePaymentSchema = z.object({
	status: z.enum(["paid", "partially_refunded", "refunded"]),
	amountPhp: z.number().int().nonnegative(),
	refundedPhp: z.number().int().nonnegative(),
	refundedAt: IsoDateTimeSchema.nullable(),
	refundReason: z.string().nullable(),
	openRefundRequestStatus: z.enum(["pending_approval", "processing"]).nullable(),
})

export const IntegrationQreditUsageItemSchema = z.object({
	/** Ledger entry id; stable, use it as the reference in the billing system. */
	id: z.string().min(1),
	/** When the Qredits were deducted. */
	chargedAt: IsoDateTimeSchema,
	/** Date the charge is billed on: the session date, or `chargedAt` when there is no session. */
	billableAt: IsoDateTimeSchema,
	enp: IntegrationQreditUsageEnpSchema,
	workspace: z
		.object({ id: z.string().min(1), name: z.string(), kind: IntegrationSubOrgKindEnum })
		.nullable(),
	service: IntegrationQreditServiceEnum,
	/** Ledger entry type, e.g. `session_fee`, `session_livekit`, `kyc`. */
	chargeType: z.string(),
	chargeLabel: z.string(),
	/** Qredits consumed (negative for a reversal). */
	qredits: z.number().int(),
	amountPhp: z.number().int(),
	/** Part of `qredits` charged past the prepaid balance (billed on a postpaid statement). */
	postpaidQredits: z.number().int().nonnegative(),
	appointment: IntegrationQreditUsageAppointmentSchema.nullable(),
	billing: IntegrationQreditUsageBillingSchema,
	cancellation: IntegrationQreditUsageCancellationSchema.nullable(),
	/** Null when the session has no client payment, or the charge has no session. */
	payment: IntegrationQreditUsagePaymentSchema.nullable(),
})

export const ListIntegrationQreditUsageInputSchema = QreditUsagePeriodInputSchema.extend({
	service: IntegrationQreditServiceEnum.optional(),
	/** Only charges on sessions in this status. Returns unfinished sessions without `includeUnfinished`. */
	appointmentStatus: z
		.enum(["pending", "quote_sent", "confirmed", "in_session", "ended", "declined", "cancelled"])
		.optional(),
	page: z.coerce.number().int().min(0).optional().default(0),
	limit: z.coerce.number().int().min(1).max(500).optional().default(100),
}).refine(periodIsOrdered, PERIOD_ORDER_ERROR)

export const ListIntegrationQreditUsageResultSchema = z.object({
	phpPerQredit: z.number().int().positive(),
	items: z.array(IntegrationQreditUsageItemSchema),
	total: z.number().int().nonnegative(),
	page: z.number().int().min(0),
	limit: z.number().int().min(1).max(500),
})

export const IntegrationQreditChargeTotalSchema = z.object({
	chargeType: z.string(),
	chargeLabel: z.string(),
	count: z.number().int().nonnegative(),
	qredits: z.number().int(),
	amountPhp: z.number().int(),
})

export const IntegrationQreditServiceTotalSchema = z.object({
	service: IntegrationQreditServiceEnum,
	/** Distinct appointments charged under this service (0 for non-session charges). */
	sessions: z.number().int().nonnegative(),
	qredits: z.number().int(),
	amountPhp: z.number().int(),
	postpaidQredits: z.number().int().nonnegative(),
	charges: z.array(IntegrationQreditChargeTotalSchema),
})

export const IntegrationEnpQreditUsageSummarySchema = z.object({
	enp: IntegrationQreditUsageEnpSchema,
	totals: z.object({
		/** Everything used in the period. */
		qredits: z.number().int(),
		amountPhp: z.number().int(),
		/** Covered by Qredits the ENP had already bought. */
		prepaidQredits: z.number().int(),
		prepaidAmountPhp: z.number().int(),
		/** Used past the prepaid balance and not yet paid for. */
		postpaidQredits: z.number().int().nonnegative(),
		postpaidAmountPhp: z.number().int().nonnegative(),
	}),
	byService: z.array(IntegrationQreditServiceTotalSchema),
})

export const GetIntegrationQreditUsageSummaryInputSchema = QreditUsagePeriodInputSchema.refine(
	periodIsOrdered,
	PERIOD_ORDER_ERROR
)

export const IntegrationQreditUsageSummaryResultSchema = z.object({
	period: z.object({ from: IsoDateTimeSchema, to: IsoDateTimeSchema }),
	phpPerQredit: z.number().int().positive(),
	items: z.array(IntegrationEnpQreditUsageSummarySchema),
})

export type IntegrationEnpProfile = z.infer<typeof IntegrationEnpProfileSchema>
export type IntegrationFirmSubOrg = z.infer<typeof IntegrationFirmSubOrgSchema>
export type IntegrationEnpReviewStatus = z.infer<typeof IntegrationEnpReviewStatusEnum>
export type IntegrationCommissionCertificateStatus = z.infer<
	typeof IntegrationCommissionCertificateStatusEnum
>
export type ListIntegrationEnpsInput = z.infer<typeof ListIntegrationEnpsInputSchema>
export type ListIntegrationEnpsResult = z.infer<typeof ListIntegrationEnpsResultSchema>
export type GetIntegrationEnpInput = z.infer<typeof GetIntegrationEnpInputSchema>
export type IntegrationEnterpriseClient = z.infer<typeof IntegrationEnterpriseClientSchema>
export type IntegrationEnterpriseOrg = z.infer<typeof IntegrationEnterpriseOrgSchema>
export type IntegrationEnterpriseClientRelation = z.infer<
	typeof IntegrationEnterpriseClientRelationEnum
>
export type ListIntegrationEnterpriseClientsInput = z.infer<
	typeof ListIntegrationEnterpriseClientsInputSchema
>
export type ListIntegrationEnterpriseClientsResult = z.infer<
	typeof ListIntegrationEnterpriseClientsResultSchema
>
export type GetIntegrationEnterpriseClientInput = z.infer<
	typeof GetIntegrationEnterpriseClientInputSchema
>
export type IntegrationQreditService = z.infer<typeof IntegrationQreditServiceEnum>
export type IntegrationQreditUsageEnp = z.infer<typeof IntegrationQreditUsageEnpSchema>
export type IntegrationQreditUsageItem = z.infer<typeof IntegrationQreditUsageItemSchema>
export type IntegrationQreditUsagePayment = z.infer<typeof IntegrationQreditUsagePaymentSchema>
export type ListIntegrationQreditUsageInput = z.infer<typeof ListIntegrationQreditUsageInputSchema>
export type ListIntegrationQreditUsageResult = z.infer<
	typeof ListIntegrationQreditUsageResultSchema
>
export type IntegrationEnpQreditUsageSummary = z.infer<
	typeof IntegrationEnpQreditUsageSummarySchema
>
export type GetIntegrationQreditUsageSummaryInput = z.infer<
	typeof GetIntegrationQreditUsageSummaryInputSchema
>
export type IntegrationQreditUsageSummaryResult = z.infer<
	typeof IntegrationQreditUsageSummaryResultSchema
>

/** VAT registration and TIN for one ENP, for external billing. */
export const IntegrationEnpTaxStatusSchema = z.object({
	/** Same id as `GET /external/enps` items (`enp_profiles.user_id`). */
	enpId: z.string().min(1),
	userId: z.string().min(1),
	/** Display name built from the name parts `GET /external/enps` returns. */
	name: z.string(),
	vatRegistrationType: EnpVatRegistrationTypeSchema,
	vatRegistered: z.boolean(),
	/** `0.12` when VAT-registered, otherwise `0`. */
	vatRate: z.union([z.literal(0), z.literal(ENP_VAT_RATE)]),
	tin: z.string().nullable(),
	updatedAt: IsoDateTimeSchema,
})

export const ListIntegrationEnpTaxStatusInputSchema = z.object({
	page: z.coerce.number().int().min(0).optional().default(0),
	limit: z.coerce.number().int().min(1).max(100).optional().default(20),
	/** ENP user id, the same `id` returned by `GET /external/enps`. */
	enpId: z.string().min(1).optional(),
	vatRegistrationType: EnpVatRegistrationTypeSchema.optional(),
	/** Inclusive lower bound on the profile `updatedAt`. */
	updatedSince: IsoDateTimeSchema.optional(),
})

export const ListIntegrationEnpTaxStatusResultSchema = z.object({
	items: z.array(IntegrationEnpTaxStatusSchema),
	total: z.number().int().nonnegative(),
	page: z.number().int().min(0),
	limit: z.number().int().min(1).max(100),
})

export type IntegrationEnpTaxStatus = z.infer<typeof IntegrationEnpTaxStatusSchema>
export type ListIntegrationEnpTaxStatusInput = z.infer<
	typeof ListIntegrationEnpTaxStatusInputSchema
>
export type ListIntegrationEnpTaxStatusResult = z.infer<
	typeof ListIntegrationEnpTaxStatusResultSchema
>

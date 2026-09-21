import { z } from "zod"

import { ScCommissionStatusEnum } from "../shared/enums.js"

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

export type IntegrationEnpProfile = z.infer<typeof IntegrationEnpProfileSchema>
export type ListIntegrationEnpsInput = z.infer<typeof ListIntegrationEnpsInputSchema>
export type ListIntegrationEnpsResult = z.infer<typeof ListIntegrationEnpsResultSchema>
export type GetIntegrationEnpInput = z.infer<typeof GetIntegrationEnpInputSchema>

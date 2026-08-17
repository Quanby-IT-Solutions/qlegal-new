import { z } from "zod"

import { PaymentIntentSchema, PaymentRefundRequestSchema } from "../payments/payments.schema.js"
import {
	CertificateStatusEnum,
	HypervergeStatusEnum,
	IdentityStatusEnum,
	ScCommissionStatusEnum,
	ScStatusEnum,
	UserRoleEnum,
} from "../shared/enums.js"

export const AdminUserSchema = z.object({
	id: z.string(),
	email: z.string(),
	name: z.string(),
	role: UserRoleEnum,
	complianceAuditAccess: z.boolean(),
	identityStatus: IdentityStatusEnum,
	certificateStatus: CertificateStatusEnum,
	/** ENP certification / QLearn certificate serial number. */
	certificateId: z.string().nullable().optional(),
	/** Stored ENP certification / QLearn certificate PDF file object. */
	certificateFileObjectId: z.string().nullable().optional(),
	/** ENP only — last known SC commission status (synced or admin override). */
	scCommissionStatus: ScCommissionStatusEnum.nullable().optional(),
	/** ENP only — true when `scCommissionStatus` was set manually by admin. */
	scCommissionStatusAdminOverride: z.boolean().optional(),
	isActive: z.boolean(),
	createdAt: z.string(),
})

export const AdminSecretaryAssignmentSchema = z.object({
	id: z.string(),
	enpUserId: z.string(),
	enpName: z.string(),
	enpEmail: z.string().email(),
	active: z.boolean(),
	createdAt: z.string(),
	deactivatedAt: z.string().nullable(),
})

export const AdminSecretarySchema = z.object({
	id: z.string(),
	name: z.string(),
	email: z.string().email(),
	isActive: z.boolean(),
	createdAt: z.string(),
	assignments: z.array(AdminSecretaryAssignmentSchema),
})

export const AdminCreateSecretarySchema = z.object({
	name: z.string().min(1).max(255),
	email: z.string().email().max(320),
})

export const AdminCreateSecretaryResultSchema = z.object({
	secretary: AdminSecretarySchema,
	temporaryPassword: z.string().min(12),
})

export const AdminSecretaryIdSchema = z.object({
	secretaryUserId: z.string().min(1),
})

export const AdminSecretaryAssignmentInputSchema = AdminSecretaryIdSchema.extend({
	enpUserId: z.string().min(1),
})

export const AdminAssignableEnpSchema = z.object({
	id: z.string(),
	name: z.string(),
	email: z.string().email(),
	assignedSecretaryIds: z.array(z.string()),
})

export const AdminFirmEnpSchema = z.object({
	id: z.string(),
	name: z.string(),
	email: z.string().email(),
	membershipEvent: z.enum(["invited", "joined", "moved"]),
	membershipAt: z.string(),
	appointmentCount: z.number().int().nonnegative(),
	registryActCount: z.number().int().nonnegative(),
})

export const AdminFirmDashboardSchema = z.object({
	subOrgId: z.string().nullable(),
	subOrgName: z.string().nullable(),
	availableCredits: z.number().int().nullable(),
	appointmentsRemaining: z.number().int().nonnegative(),
	lowBalance: z.boolean(),
	firmEnpCount: z.number().int().nonnegative(),
	activeSecretaryCount: z.number().int().nonnegative(),
	activeAssignmentCount: z.number().int().nonnegative(),
	appointmentCount: z.number().int().nonnegative(),
	registryActCount: z.number().int().nonnegative(),
})

export const AdminSetEnpScCommissionStatusSchema = z.object({
	userId: z.string().min(1),
	status: ScCommissionStatusEnum,
})

export const AdminDashboardStatsSchema = z.object({
	totalUsers: z.number(),
	totalEnps: z.number(),
	totalClients: z.number(),
	pendingVerifications: z.number(),
	activeSubOrgs: z.number(),
	totalPayments: z.number(),
	revenueThisMonth: z.number(),
})

export const AdminIdentityAuditSchema = z.object({
	id: z.string(),
	userId: z.string(),
	userName: z.string(),
	userEmail: z.string(),
	status: HypervergeStatusEnum,
	documentType: z.string(),
	submittedAt: z.string(),
	reviewedAt: z.string().nullable(),
	reviewerNotes: z.string().nullable(),
})

export const AdminScSyncStatusSchema = z.object({
	id: z.string(),
	actNumber: z.string(),
	enpName: z.string(),
	scStatus: ScStatusEnum,
	lastAttemptAt: z.string().nullable(),
	errorMessage: z.string().nullable(),
})

export const AdminUpdateUserRoleSchema = z.object({
	userId: z.string(),
	role: UserRoleEnum,
})

export const AdminSetComplianceAccessSchema = z.object({
	userId: z.string().min(1),
	granted: z.boolean(),
})

export const AdminReviewIdentitySchema = z.object({
	auditId: z.string(),
	decision: z.enum(["approve", "reject"]),
	notes: z.string().optional(),
})

export const AdminGrantExamRetakeSchema = z.object({
	userId: z.string(),
})

export const AdminGrantExamRetakeResultSchema = z.object({
	paymentIntentId: z.string(),
})

export const AdminUserIdParamSchema = z.object({
	userId: z.string().min(1),
})

export const AdminAuditEventSchema = z.object({
	id: z.string(),
	actorUserId: z.string().nullable(),
	eventType: z.string(),
	targetTable: z.string().nullable(),
	targetId: z.string().nullable(),
	occurredAt: z.string(),
	payload: z.record(z.string(), z.unknown()).nullable().optional(),
})

export const AdminMarkPaymentPaidSchema = z.object({
	paymentIntentId: z.string().min(1),
})

export const AdminRefundPaymentSchema = z.object({
	paymentIntentId: z.string().min(1),
	reason: z.string().min(3).max(500),
})

export const AdminRefundRequestIdSchema = z.object({
	requestId: z.string().min(1),
})

export const AdminRejectRefundRequestSchema = z.object({
	requestId: z.string().min(1),
	reason: z.string().min(3).max(500),
})

export const AdminListRefundRequestsSchema = z.object({
	status: z.enum(["pending_approval", "all"]).optional(),
})

export const PaymentRefundOutcomeEnum = z.enum(["succeeded", "pending", "failed"])

/** Result of executing a refund at the payment provider (admin approve or direct refund). */
export const AdminRefundExecutionResultSchema = z.object({
	outcome: PaymentRefundOutcomeEnum,
	message: z.string(),
	/** True when local dev marked the payment refunded after the provider call failed. */
	devFallback: z.boolean().optional(),
	providerStatusCode: z.string().nullable().optional(),
	providerStatusDescription: z.string().nullable().optional(),
	paymentIntent: PaymentIntentSchema,
	refundRequest: PaymentRefundRequestSchema.optional(),
})

export type AdminRefundExecutionResult = z.infer<typeof AdminRefundExecutionResultSchema>

/** Optional branding logo for DocOnChain create-sub-org (`photo` multipart field). */
export const AdminSubOrgCreatePhotoSchema = z.object({
	/** Raw base64 or `data:<mime>;base64,...` (max ~5MB decoded). */
	base64: z.string().min(1).max(7_000_000),
	fileName: z.string().min(1).max(255),
	mimeType: z
		.string()
		.min(1)
		.max(120)
		.refine(v => /^image\/(png|jpe?g|webp|gif)$/i.test(v), "Photo must be PNG, JPEG, WebP, or GIF"),
})

export const AdminSubOrgCreateSchema = z.object({
	ownerUserId: z.string().min(1),
	name: z.string().min(1).max(255),
	kind: z.enum(["personal", "firm"]),
	/** When true, also create a DocOnChain enterprise sub-org and store its UUID. */
	createOnDoconchain: z.boolean().optional(),
	/** Required by DocOnChain when createOnDoconchain is true. */
	address: z.string().min(1).max(500).optional(),
	subOrganizationTypeName: z.string().min(1).max(120).optional(),
	/** Link an existing DocOnChain sub-org UUID without calling create. */
	doconchainSubOrgUuid: z.string().min(1).optional(),
	/** Branding photo forwarded to DocOnChain when createOnDoconchain is true. */
	photo: AdminSubOrgCreatePhotoSchema.optional(),
})

export const AdminSubOrgUpdateSchema = z.object({
	id: z.string().min(1),
	name: z.string().min(1).max(255).optional(),
	doconchainSubOrgUuid: z.string().min(1).nullable().optional(),
	/** Paste DocOnChain credentials from create-sub-org response when they were not saved. */
	doconchainClientKey: z.string().min(1).max(500).nullable().optional(),
	doconchainClientSecret: z.string().min(1).max(500).nullable().optional(),
})

export const AdminSoftDeleteSubOrgSchema = z.object({
	subOrgId: z.string().min(1),
})

export const AdminSoftDeleteSubOrgResultSchema = z.object({
	ok: z.literal(true),
	subOrgId: z.string().min(1),
})

export const DoconchainSubOrgCreditsSchema = z.object({
	uuid: z.string().min(1),
	name: z.string().optional(),
	totalCredits: z.number().int().nonnegative(),
	remainingCredits: z.number().int().nonnegative(),
})

export const DoconchainOrgCreditsSchema = z.object({
	totalCredits: z.number().int().nonnegative(),
	usedCredits: z.number().int().nonnegative(),
	remainingCredits: z.number().int().nonnegative(),
	configured: z.boolean(),
	error: z.string().nullable().optional(),
	/** DocOnChain sub-org balances keyed by UUID (from parent org list). */
	subOrganizations: z.array(DoconchainSubOrgCreditsSchema).default([]),
})

export const AdminTransferDoconchainCreditsSchema = z.object({
	subOrgId: z.string().min(1),
	credits: z.number().int().positive(),
})

export const AdminTransferDoconchainCreditsResultSchema = z.object({
	ok: z.literal(true),
	subOrgId: z.string(),
	doconchainSubOrgUuid: z.string(),
	transferredCredits: z.number().int().positive(),
	remainingParentCredits: z.number().int().nonnegative().nullable(),
})

export const AdminAddDoconchainMemberSchema = z.object({
	subOrgId: z.string().min(1),
	email: z.string().email().max(320),
	firstName: z.string().min(1).max(120),
	lastName: z.string().min(1).max(120),
	role: z.enum(["Member", "Admin"]).default("Member"),
})

export const AdminAddDoconchainMemberResultSchema = z.object({
	ok: z.literal(true),
	subOrgId: z.string(),
	doconchainOrganizationId: z.string(),
	email: z.string().email(),
	message: z.string().nullable(),
	/**
	 * - `moved`: already on parent org (Quanby login auto-join) → moved into this sub-org
	 * - `joined`: auto-joined into this sub-org (no email acceptance step)
	 * - `invited`: email invite sent (brand-new DocOnChain users only)
	 */
	action: z.enum(["moved", "joined", "invited"]).default("joined"),
	/**
	 * QLegal local tenancy sync status. Existing ENPs are moved into this sub-org locally so
	 * firm-only pickers and firm credits use the same source of truth.
	 */
	qlegalMembership: z.enum(["updated", "already_in_sub_org", "not_qlegal_enp"]),
	qlegalUserId: z.string().nullable(),
	previousSubOrgId: z.string().nullable(),
})

export const AdminListDoconchainSubOrgMembersSchema = z.object({
	subOrgId: z.string().min(1),
})

export const DoconchainSubOrgMemberSchema = z.object({
	id: z.string().nullable(),
	name: z.string(),
	email: z.string(),
	role: z.string(),
	status: z.string().nullable(),
})

export const AdminListDoconchainSubOrgMembersResultSchema = z.object({
	subOrgId: z.string(),
	doconchainSubOrgUuid: z.string(),
	members: z.array(DoconchainSubOrgMemberSchema),
})

export const AdminMoveDoconchainMemberToParentSchema = z.object({
	subOrgId: z.string().min(1),
	/** DocOnChain member id (from list members). */
	memberId: z.string().min(1),
	/** Member email, used to remove matching QLegal ENP firm routing when present. */
	email: z.string().email().max(320).optional(),
	/** Role on the parent after move. Preserve Owner when moving the parent org account. */
	role: z.enum(["Member", "Admin", "Owner"]).default("Member"),
})

export const AdminMoveDoconchainMemberToParentResultSchema = z.object({
	ok: z.literal(true),
	subOrgId: z.string(),
	memberId: z.string(),
	email: z.string().email().nullable(),
	parentOrganizationId: z.string(),
	qlegalMembership: z
		.enum(["restored_previous_sub_org", "not_in_firm", "not_qlegal_enp"])
		.optional(),
	restoredSubOrgId: z.string().nullable().optional(),
	message: z.string().nullable(),
})

export type DoconchainSubOrgCredits = z.infer<typeof DoconchainSubOrgCreditsSchema>
export type DoconchainOrgCredits = z.infer<typeof DoconchainOrgCreditsSchema>
export type DoconchainSubOrgMember = z.infer<typeof DoconchainSubOrgMemberSchema>
export type AdminListDoconchainSubOrgMembersResult = z.infer<
	typeof AdminListDoconchainSubOrgMembersResultSchema
>

export const AdminCommissionStatusEnum = z.enum(["active", "expired", "suspended"])

export const AdminRegistryOversightEntrySchema = z.object({
	enpUserId: z.string(),
	enpName: z.string(),
	totalActs: z.number().int(),
	pendingScActs: z.number().int(),
	failedScActs: z.number().int(),
	lastActivityAt: z.string().nullable(),
	commissionStatus: AdminCommissionStatusEnum,
})

export type AdminRegistryOversightEntry = z.infer<typeof AdminRegistryOversightEntrySchema>

export const AdminCancellationAnalyticsInputSchema = z.object({
	from: z.string().min(1),
	to: z.string().min(1),
	cancelledBy: z.enum(["client", "enp", "all"]).default("all"),
})

export const AdminCancellationReasonBreakdownSchema = z.object({
	code: z.string(),
	label: z.string(),
	cancelledBy: z.enum(["client", "enp"]),
	count: z.number().int().nonnegative(),
})

export const AdminCancellationTrendPointSchema = z.object({
	date: z.string(),
	clientCount: z.number().int().nonnegative(),
	enpCount: z.number().int().nonnegative(),
})

export const AdminCancellationRecentItemSchema = z.object({
	id: z.string(),
	title: z.string(),
	scheduledAt: z.string(),
	cancelledAt: z.string(),
	cancelledBy: z.enum(["client", "enp"]),
	reasonCode: z.string(),
	reasonLabel: z.string(),
	reasonText: z.string().nullable(),
	clientName: z.string().nullable(),
	enpName: z.string().nullable(),
})

export const AdminCancellationAnalyticsSchema = z.object({
	totals: z.object({
		all: z.number().int().nonnegative(),
		client: z.number().int().nonnegative(),
		enp: z.number().int().nonnegative(),
	}),
	reasonBreakdown: z.array(AdminCancellationReasonBreakdownSchema),
	trend: z.array(AdminCancellationTrendPointSchema),
	recent: z.array(AdminCancellationRecentItemSchema),
})

export type AdminCancellationAnalyticsInput = z.infer<typeof AdminCancellationAnalyticsInputSchema>
export type AdminCancellationAnalytics = z.infer<typeof AdminCancellationAnalyticsSchema>
export type AdminCancellationReasonBreakdown = z.infer<
	typeof AdminCancellationReasonBreakdownSchema
>
export type AdminCancellationRecentItem = z.infer<typeof AdminCancellationRecentItemSchema>

export type AdminSubOrgCreateInput = z.infer<typeof AdminSubOrgCreateSchema>
export type AdminSubOrgCreatePhoto = z.infer<typeof AdminSubOrgCreatePhotoSchema>

export type AdminUser = z.infer<typeof AdminUserSchema>
export type AdminSecretary = z.infer<typeof AdminSecretarySchema>
export type AdminCreateSecretaryInput = z.infer<typeof AdminCreateSecretarySchema>
export type AdminCreateSecretaryResult = z.infer<typeof AdminCreateSecretaryResultSchema>
export type AdminAssignableEnp = z.infer<typeof AdminAssignableEnpSchema>
export type AdminFirmEnp = z.infer<typeof AdminFirmEnpSchema>
export type AdminFirmDashboard = z.infer<typeof AdminFirmDashboardSchema>
export type AdminDashboardStats = z.infer<typeof AdminDashboardStatsSchema>
export type AdminIdentityAudit = z.infer<typeof AdminIdentityAuditSchema>
export type AdminScSyncStatus = z.infer<typeof AdminScSyncStatusSchema>

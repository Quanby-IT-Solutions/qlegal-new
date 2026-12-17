import { z } from "zod"

import { ChatbotSectionSchema } from "../chatbot/chatbot.schema.js"
import {
	EnpPartnerApplicationEnpStatusSchema,
	EnpPartnerApplicationStatusSchema,
	EnpPartnerApplicationYesNoSchema,
} from "../enp-partner-applications/enp-partner-applications.schema.js"
import {
	PartnerOrderBusinessTypeSchema,
	PartnerOrderDomainManagementSchema,
	PartnerOrderHostingSchema,
	PartnerOrderInitialTermSchema,
	PartnerOrderStatusSchema,
} from "../partner-orders/partner-orders.schema.js"
import { PaymentIntentSchema, PaymentRefundRequestSchema } from "../payments/payments.schema.js"
import {
	SalesLeadHelpTopicSchema,
	SalesLeadStatusSchema,
} from "../sales-leads/sales-leads.schema.js"
import {
	AccountTierEnum,
	CertificateStatusEnum,
	HypervergeStatusEnum,
	IdentityStatusEnum,
	PaymentIntentStatusEnum,
	ScCommissionStatusEnum,
	ScStatusEnum,
	UserRoleEnum,
} from "../shared/enums.js"
import { BoundedJsonRecordSchema, HexColorSchema } from "../shared/schemas.js"
import { CtcStageEnum } from "../signed/ctc-request.schema.js"

const AdminAssignableUserRoleEnum = z.enum([
	"enp",
	"client",
	"admin",
	"super_admin",
	"maxwell",
	"sub_org_admin",
])

/**
 * Users & Roles listing role. Same as `UserRoleEnum` plus `lawyer`: an ENP applicant who
 * finished the QLearn course but has no Superadmin-approved commission certificate.
 * `enp` here means an approved commission certificate (can notarize).
 */
export const AdminUserRoleEnum = z.enum([...UserRoleEnum.options, "lawyer"])
export type AdminUserRole = z.infer<typeof AdminUserRoleEnum>

/** T-008 §3.3: a role the viewer may pick in the Users & Roles role cell. */
export const AdminRoleOptionSchema = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("staff"),
		value: z.enum(["super_admin", "maxwell", "admin", "sub_org_admin"]),
		label: z.string(),
		hint: z.string().optional(),
	}),
	z.object({
		/** "Remove staff role": writes no staff role; the certificate decides ENP (Rev 1 R6). */
		kind: z.literal("remove_staff"),
		value: z.enum(["enp", "client"]),
		label: z.string(),
		hint: z.string(),
		resultingRole: z.enum(["enp", "lawyer", "client"]),
		resultingRoleLabel: z.string(),
	}),
])
export type AdminRoleOption = z.infer<typeof AdminRoleOptionSchema>

/** Server-computed editability of a user's role for the current viewer (T-008 §3.3). */
export const AdminRoleEditSchema = z.discriminatedUnion("editable", [
	z.object({
		editable: z.literal(false),
		reason: z.enum(["self", "staff_target", "legacy_role_needs_super_admin"]),
	}),
	z.object({
		editable: z.literal(true),
		current: z.object({ value: AdminUserRoleEnum, label: z.string() }),
		/** Excludes the current role; already filtered by the viewer's rights. */
		options: z.array(AdminRoleOptionSchema),
	}),
])
export type AdminRoleEdit = z.infer<typeof AdminRoleEditSchema>

export const AdminUserSchema = z.object({
	id: z.string(),
	email: z.string(),
	name: z.string(),
	/** E.164 mobile from ENP/client profile when set. */
	phone: z.string().nullable(),
	/** Raw role for logic only; display `roleLabel` (T-008 §3.4). */
	role: AdminUserRoleEnum,
	/** Display label from the shared role-label map. Never the raw value. */
	roleLabel: z.string(),
	/** What the viewer may change this user's role to (Users list and role-change result). */
	roleEdit: AdminRoleEditSchema.optional(),
	/** Normal (non-staff) role: what "Remove staff role" would save (T-008 §3.7). */
	accountRole: z.enum(["enp", "lawyer", "client"]).optional(),
	complianceAuditAccess: z.boolean(),
	/** Stored email OTP MFA preference (`users.email_mfa_enabled`). */
	emailMfaEnabled: z.boolean().optional(),
	/** Super-admin flag: eKYC and liveness are treated as passed (`users.kyc_bypass`). */
	kycBypass: z.boolean().optional(),
	/** The ID on the profile was recorded by a super admin (not HyperVerge). */
	manualIdentity: z.boolean().optional(),
	/** Admin label only. Does not control who can offer or take consultations. */
	accountTier: AccountTierEnum,
	identityStatus: IdentityStatusEnum,
	certificateStatus: CertificateStatusEnum,
	/** ENP certification / QLearn certificate serial number. */
	certificateId: z.string().nullable().optional(),
	/** True when the stored certificate id is a real QLearn-issued certificate. */
	hasQlearnCertificate: z.boolean().optional(),
	/** Stored ENP certification / QLearn certificate PDF file object. */
	certificateFileObjectId: z.string().nullable().optional(),
	/** ENP training completion timestamp used for QLearn certificate issuance tracking. */
	courseCompletedAt: z.string().nullable().optional(),
	/** ENP only — last known SC commission status (synced or admin override). */
	scCommissionStatus: ScCommissionStatusEnum.nullable().optional(),
	/** ENP only — true when `scCommissionStatus` was set manually by admin. */
	scCommissionStatusAdminOverride: z.boolean().optional(),
	isActive: z.boolean(),
	createdAt: z.string(),
	/** Firm sub-organization name when this user is an ENP in a firm. */
	subOrgName: z.string().nullable().optional(),
})

export const AdminListUsersCreatedAtPresetEnum = z.enum(["all", "today", "7d", "30d"])
export const AdminListUsersCertificateFilterEnum = z.enum([
	"all",
	"qlearn",
	"issued_today",
	"issued_7d",
	"issued_30d",
])
/** Query-string values for the users.deletedAt list filter. No default: omitted stays omitted. */
export const AdminListUsersAccountStatusEnum = z.enum(["active", "deactivated", "all"])

export const AdminListUsersInputSchema = z.object({
	page: z.coerce.number().int().min(0).optional().default(0),
	limit: z.coerce.number().int().min(1).max(100).optional().default(10),
	search: z.string().trim().max(200).optional(),
	role: AdminUserRoleEnum.optional(),
	accountTier: AccountTierEnum.optional(),
	createdAtPreset: AdminListUsersCreatedAtPresetEnum.optional().default("all"),
	certificateFilter: AdminListUsersCertificateFilterEnum.optional().default("all"),
	includeDeleted: z.coerce.boolean().optional().default(false),
	/** Explicit account status filter. `includeDeleted` remains supported for older callers. */
	accountStatus: AdminListUsersAccountStatusEnum.optional(),
	/** Filter ENPs by firm sub-organization. */
	subOrgId: z.string().min(1).optional(),
})

export const AdminUserSummarySchema = z.object({
	total: z.number().int().nonnegative(),
	active: z.number().int().nonnegative(),
	deactivated: z.number().int().nonnegative(),
	enps: z.number().int().nonnegative(),
	/** Course done, no approved commission certificate. Optional for older payloads. */
	lawyers: z.number().int().nonnegative().optional(),
	clients: z.number().int().nonnegative(),
	qlearnCertificates: z.number().int().nonnegative(),
	issuedToday: z.number().int().nonnegative(),
	certificateIssuanceDaily: z.array(
		z.object({
			date: z.string(),
			label: z.string(),
			count: z.number().int().nonnegative(),
		})
	),
})

export const AdminListUsersResultSchema = z.object({
	items: z.array(AdminUserSchema),
	total: z.number().int().nonnegative(),
	page: z.number().int().min(0),
	limit: z.number().int().min(1).max(100),
	summary: AdminUserSummarySchema,
})

/** `enp` = ENP Secretary (signing prep); `enterprise` = Enterprise Secretary (view-only). */
export const SecretaryKindEnum = z.enum(["enp", "enterprise"])

export const AdminSecretarySchema = z.object({
	id: z.string(),
	email: z.string().email(),
	name: z.string(),
	role: z.literal("secretary"),
	kind: SecretaryKindEnum,
	isActive: z.boolean(),
	/** True while the email is only reserved — the secretary has not signed up yet (`id` is the invite id). */
	invitePending: z.boolean().default(false),
	subOrgId: z.string(),
	subOrgName: z.string(),
	coveredEnpCount: z.number().int().nonnegative(),
	createdAt: z.string(),
})

export const AdminCreateSecretaryInputSchema = z.object({
	name: z.string().trim().min(1).max(255),
	email: z.string().trim().email().max(255),
	kind: SecretaryKindEnum.default("enp"),
})

/** The secretary account is created when the invited email signs up (email/password or Google). */
export const AdminCreateSecretaryResultSchema = AdminSecretarySchema

export const AdminSetEnpScCommissionStatusSchema = z.object({
	userId: z.string().min(1),
	status: ScCommissionStatusEnum,
})

export const AdminDashboardStatsSchema = z.object({
	totalUsers: z.number(),
	/** Non-deleted accounts. */
	activeUsers: z.number(),
	totalEnps: z.number(),
	totalClients: z.number(),
	pendingVerifications: z.number(),
	activeSubOrgs: z.number(),
	totalPayments: z.number(),
	revenueThisMonth: z.number(),
	/** Sum of succeeded payment amounts (PHP, all time). */
	revenuePaid: z.number(),
	/** Sum of pending/processing payment amounts (PHP). */
	revenuePending: z.number(),
	/** Registry acts with `scStatus === sync_failed`. */
	failedSyncs: z.number(),
})

export const AdminIdentityAuditSchema = z.object({
	id: z.string(),
	userId: z.string(),
	userName: z.string(),
	userEmail: z.string(),
	hvTransactionId: z.string().nullable(),
	status: HypervergeStatusEnum,
	documentType: z.string(),
	submittedAt: z.string(),
	reviewedAt: z.string().nullable(),
	reviewerNotes: z.string().nullable(),
	/** HyperVerge reported a reviewer decision that has not been synced to the user yet. */
	hvDecisionReady: z.boolean(),
	/** Approved, but the ID images or OCR were never saved; a superadmin sync fetches them once. */
	kycArtifactsMissing: z.boolean(),
	/**
	 * HyperVerge Results API has no record for this KYC ID (purged or never retained).
	 * Sync cannot apply a decision; use Admin → Users → Upload manual ID (or ask the user to redo KYC).
	 */
	hvRecordMissing: z.boolean(),
	/** Latest incomplete-KYC support outreach email for this transaction, if any. */
	outreachEmailedAt: z.string().nullable(),
	/** How many outreach emails admins have sent for this transaction. */
	outreachEmailCount: z.number().int().nonnegative(),
	/** A declined KYC decision a super admin may approve (Approve action). */
	adminApprovable: z.boolean().optional(),
})

/** Why HyperVerge's manually_declined decision should land on the user. */
export const AdminManualDeclineReasonSchema = z.enum(["face_dedupe", "plain_decline"])
export type AdminManualDeclineReason = z.infer<typeof AdminManualDeclineReasonSchema>

export const AdminSyncIdentityAuditSchema = z.object({
	id: z.string().min(1),
	/**
	 * Required when HyperVerge's status is manually_declined: face duplicate vs other decline.
	 * Omitted on the first sync probe; returned as `needs_decline_reason` until provided.
	 */
	manualDeclineReason: AdminManualDeclineReasonSchema.optional(),
})

export const AdminSyncIdentityAuditResultSchema = z.object({
	result: z.enum([
		"applied",
		"still_review",
		"not_found",
		"artifacts_synced",
		"artifacts_unavailable",
		"needs_decline_reason",
	]),
	status: z.string().optional(),
})

/** Super admin approves a declined or manually declined KYC record; a reason is required. */
export const AdminApproveIdentityAuditSchema = z.object({
	id: z.string().min(1),
	reason: z
		.string()
		.trim()
		.min(1, "Enter the reason for approving this KYC.")
		.max(2000, "Keep the reason under 2,000 characters."),
})

export const AdminApproveIdentityAuditResultSchema = z.object({
	ok: z.literal(true),
	id: z.string(),
	status: z.literal("manually_approved"),
	/** The decision that was replaced (kept in the record's history). */
	previousStatus: z.string().nullable(),
	identityStatus: z.string(),
	approvedAt: z.string(),
	approvedByUserId: z.string(),
})

/** Super/admin outreach when a KYC attempt looks incomplete or stuck. */
export const AdminNotifyIdentityAuditSchema = z.object({
	id: z.string().min(1),
})

export const AdminNotifyIdentityAuditResultSchema = z.object({
	ok: z.literal(true),
	email: z.string().email(),
	emailedAt: z.string(),
	outreachEmailCount: z.number().int().positive(),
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
	role: AdminAssignableUserRoleEnum,
	/**
	 * The target's role as the caller last saw it (`AdminUser.role`). A mismatch is a CONFLICT
	 * whose data is `{ currentRole }` (T-009).
	 */
	expectedCurrentRole: AdminUserRoleEnum,
})

export const AdminSetComplianceAccessSchema = z.object({
	userId: z.string().min(1),
	granted: z.boolean(),
})

export const AdminSetUserEmailMfaSchema = z.object({
	userId: z.string().min(1),
	enabled: z.boolean(),
})

export const AdminSetUserAccountTierSchema = z.object({
	userId: z.string().min(1),
	accountTier: AccountTierEnum,
})

export const AdminGrantExamRetakeSchema = z.object({
	userId: z.string(),
})

export const AdminGrantExamRetakeResultSchema = z.object({
	paymentIntentId: z.string(),
})

export const AdminSyncQlearnEnpProfilesResultSchema = z.object({
	sent: z.number().int().nonnegative(),
	updated: z.number().int().nonnegative(),
	upserted: z.number().int().nonnegative(),
	failed: z.array(
		z.object({
			id: z.string(),
			message: z.string(),
		})
	),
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
	payload: BoundedJsonRecordSchema.nullable().optional(),
})

export const AdminMarkPaymentPaidSchema = z.object({
	paymentIntentId: z.string().min(1),
})

/** Records an external quote payment proof received outside the client upload flow. */
export const AdminRecordExternalQuotePaymentProofSchema = z.object({
	appointmentId: z.string().min(1),
	referenceNo: z.string().trim().min(1).max(200),
	reasonEvidenceNote: z.string().trim().min(3).max(1000),
	proofFileObjectId: z.string().min(1).optional(),
})
export type AdminRecordExternalQuotePaymentProofInput = z.infer<
	typeof AdminRecordExternalQuotePaymentProofSchema
>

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

export const AdminSubOrgCreateSchema = z.object({
	ownerUserId: z.string().min(1),
	name: z.string().min(1).max(255),
	kind: z.enum(["personal", "firm"]),
})

export const AdminSubOrgUpdateSchema = z.object({
	id: z.string().min(1),
	name: z.string().min(1).max(255).optional(),
	primaryColor: HexColorSchema.nullable().optional(),
	accentColor: HexColorSchema.nullable().optional(),
	logoFileObjectId: z.string().min(1).nullable().optional(),
	dashboardHeadline: z.string().trim().max(120).nullable().optional(),
	dashboardTagline: z.string().trim().max(240).nullable().optional(),
})

export const AdminDoconchainParentOrgSchema = z.object({
	organization: z
		.object({
			id: z.string(),
			name: z.string(),
			type: z.string().nullable(),
			createdAt: z.string().nullable(),
			updatedAt: z.string().nullable(),
		})
		.nullable(),
	credits: z
		.object({
			total: z.number(),
			used: z.number(),
			remaining: z.number(),
		})
		.nullable(),
	error: z.string().nullable(),
})

export const AdminDoconchainSubOrgSchema = z.object({
	id: z.string(),
	uuid: z.string(),
	name: z.string(),
	address: z.string().nullable(),
	type: z.string().nullable(),
	status: z.string().nullable(),
	photoUrl: z.string().nullable(),
	totalCredits: z.number().nullable(),
	remainingCredits: z.number().nullable(),
	createdAt: z.string().nullable(),
	updatedAt: z.string().nullable(),
	/** Stored public client key/id for server-side DocOnChain calls. */
	clientId: z.string().nullable(),
	/** Masked secret suffix only; raw value requires the explicit reveal endpoint. */
	clientSecretMasked: z.string().nullable(),
	/** True when Quanby Legal has a stored client secret for this sub-org. */
	hasClientSecret: z.boolean().default(false),
	/** Back-compat alias for admin UI controls that need to know credentials exist. */
	hasCredentials: z.boolean().default(false),
	/** Provisioned QLegal `sub_org_admin` for this firm, when linked. */
	adminUserId: z.string().nullable().optional(),
	adminName: z.string().nullable().optional(),
	adminEmail: z.string().nullable().optional(),
	/** True when a sub-org admin invite exists and has not been accepted. */
	adminInvitePending: z.boolean().optional(),
	/** Linked QLegal firm sub-org id when provisioned. */
	qlegalSubOrgId: z.string().nullable().optional(),
	/** ENPs attributed to this sub-org via onboarding selection. */
	enpSignupCount: z.number().int().nonnegative().optional(),
	/** ENP Partner Network lead applications for this sub-org. */
	enpPartnerApplicationCount: z.number().int().nonnegative().optional(),
})

export const AdminDoconchainSubOrgTypeSchema = z.object({
	id: z.string(),
	name: z.string(),
	description: z.string().nullable(),
})

export const AdminDoconchainSubOrgCreateSchema = z.object({
	name: z.string().min(1).max(255),
	address: z.string().min(1).max(500),
	subOrganizationTypeName: z.string().min(1).max(100),
	adminName: z.string().trim().min(1).max(255),
	adminEmail: z.string().trim().email().max(255),
	/** Optional branding image for DocOnChain (`photo` multipart field). */
	photo: z
		.object({
			filename: z.string().min(1).max(255),
			contentType: z.string().min(1).max(100),
			base64: z.string().min(1),
		})
		.optional(),
})

/** Create response is masked; raw secrets require the explicit reveal endpoint. */
export const AdminDoconchainSubOrgCreateResultSchema = AdminDoconchainSubOrgSchema.extend({
	inviteEmail: z.string().email(),
	qlegalSubOrgId: z.string(),
	/** Null while the admin email is only a placeholder pending sign-up. */
	adminUserId: z.string().nullable(),
})

export const AdminDoconchainSubOrgCredentialsInputSchema = z.object({
	subOrganizationUuid: z.string().min(1),
})

export const AdminDoconchainSubOrgCredentialsSchema = z.object({
	subOrganizationUuid: z.string(),
	name: z.string(),
	clientKey: z.string(),
	clientSecretMasked: z.string().nullable(),
	hasClientSecret: z.boolean(),
})

export const AdminDoconchainSubOrgSecretInputSchema = z.object({
	id: z.string().trim().min(1),
})

export const AdminDoconchainSubOrgSecretRevealSchema = z.object({
	id: z.string(),
	clientId: z.string().nullable(),
	clientSecret: z.string(),
})

export const AdminDoconchainTransferCreditsSchema = z.object({
	subOrganizationUuid: z.string().min(1),
	credits: z.coerce.number().int().positive().max(1_000_000),
})

export const AdminDoconchainSubOrgInviteEnsureSchema = z.object({
	subOrganizationUuid: z.string().min(1),
	/** DocOnChain numeric/string org id used for auto-join. */
	doconchainOrganizationId: z.string().min(1),
	name: z.string().min(1).max(255),
})

export const AdminResendSubOrgAdminInviteSchema = z.object({
	subOrganizationUuid: z.string().min(1),
})

export const AdminResendSubOrgAdminInviteResultSchema = z.object({
	ok: z.literal(true),
	inviteEmail: z.string().email(),
})

export const AdminInviteFirmClientSchema = z.object({
	subOrgId: z.string().min(1),
	email: z.string().email(),
	name: z.string().min(1).max(255).optional(),
})

export const AdminFirmClientInviteSchema = z.object({
	id: z.string(),
	subOrgId: z.string(),
	email: z.string().email(),
	name: z.string().nullable(),
	invitedByEnpName: z.string().nullable(),
	expiresAt: z.string().nullable(),
	acceptedAt: z.string().nullable(),
	userId: z.string().nullable(),
	createdAt: z.string(),
})

export const AdminListFirmClientInvitesSchema = z.object({
	subOrgId: z.string().min(1),
})

export const AdminResendFirmClientInviteSchema = z.object({
	id: z.string().min(1),
})

export const AdminResendFirmClientInviteResultSchema = z.object({
	ok: z.literal(true),
	inviteEmail: z.string().email(),
})

export const AdminDoconchainSubOrgInviteSchema = z.object({
	subOrganizationUuid: z.string(),
	doconchainOrganizationId: z.string(),
	name: z.string(),
	token: z.string(),
	inviteUrl: z.string(),
	createdAt: z.string(),
	/** Linked QLegal firm workspace used for Qredit inventory. */
	qlegalSubOrgId: z.string().nullable().optional(),
})

export const AdminDoconchainTransferCreditsResultSchema = z.object({
	success: z.boolean(),
	message: z.string().nullable(),
	parentOrgUuid: z.string().nullable(),
	subOrganizationUuid: z.string().nullable(),
	transferredCredits: z.number().nullable(),
	remainingCredits: z.number().nullable(),
})

export const AdminDoconchainOrgMemberSchema = z.object({
	id: z.string(),
	name: z.string(),
	email: z.string(),
	role: z.string().nullable(),
	organizationId: z.string().nullable(),
	status: z.string().nullable(),
})

export const AdminDoconchainMoveMemberSchema = z.object({
	/** DocOnChain member email (resolved to memberId server-side). */
	email: z.string().email(),
	/** Target DocOnChain organization / sub-org numeric id. */
	organizationId: z.string().min(1),
	role: z.string().min(1).max(100).default("Member"),
})

export const AdminDoconchainMovedMemberSchema = z.object({
	id: z.string(),
	organizationId: z.string().nullable(),
	role: z.string().nullable(),
	email: z.string().nullable(),
	name: z.string().nullable(),
	status: z.string().nullable(),
})

export const AdminDoconchainSubOrgMembersInputSchema = z.object({
	subOrganizationUuid: z.string().min(1),
})

export const AdminDoconchainSubOrgMemberSchema = z.object({
	id: z.string().nullable(),
	name: z.string(),
	email: z.string(),
	role: z.string().nullable(),
	status: z.string().nullable(),
	/** True when this email is a QLegal ENP assigned to the linked firm sub-org. */
	qlegalMember: z.boolean().optional(),
})

export const AdminDoconchainDeleteSubOrgMemberSchema = z.object({
	subOrganizationUuid: z.string().min(1),
	subOrgMemberId: z.string().min(1),
})

/** Delete a DocOnChain sub-organization (must have no members/admins). */
export const AdminDoconchainDeleteSubOrgSchema = z.object({
	subOrganizationUuid: z.string().min(1),
})

export const AdminDoconchainParentOrgSyncStatusSchema = z.enum([
	"joined",
	"already_member",
	"skipped_not_configured",
	"skipped_no_email",
	"failed",
])

export const AdminDoconchainParentOrgSyncItemSchema = z.object({
	email: z.string(),
	status: AdminDoconchainParentOrgSyncStatusSchema,
	message: z.string().nullable(),
	organizationId: z.string().nullable(),
})

export const AdminDoconchainParentOrgSyncInputSchema = z
	.object({
		emails: z.array(z.string().email()).min(1).max(200).optional(),
		syncAllNonDeleted: z.boolean().optional(),
		limit: z.number().int().min(1).max(200).optional(),
	})
	.refine(data => Boolean(data.emails?.length) || data.syncAllNonDeleted === true, {
		message: "Provide at least one email or set syncAllNonDeleted",
	})

export const AdminDoconchainParentOrgSyncResultSchema = z.object({
	organizationId: z.string().nullable(),
	results: z.array(AdminDoconchainParentOrgSyncItemSchema),
})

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

/** System-wide certified true copy requests (client ↔ ENP) for Electronic Notarial Admin oversight. */
export const AdminCtcRequestOutcomeEnum = z.enum(["pending", "granted", "refused"])

export const AdminListCtcRequestsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(50),
	offset: z.coerce.number().int().min(0).default(0),
	outcome: AdminCtcRequestOutcomeEnum.optional(),
})

export const AdminCtcRequestSchema = z.object({
	id: z.string(),
	enpUserId: z.string(),
	enpName: z.string(),
	requesterUserId: z.string().nullable(),
	requesterName: z.string(),
	registryActId: z.string().nullable(),
	registryActTitle: z.string().nullable(),
	entryNumber: z.string().nullable(),
	bookNo: z.string().nullable(),
	appointmentId: z.string().nullable(),
	requestType: z.enum(["inspect", "copy", "disposal"]),
	lawfulPurpose: z.string(),
	requesterPaymentMethod: z.enum(["cash", "online"]).nullable(),
	ctcPaymentStatus: PaymentIntentStatusEnum.nullable(),
	outcome: AdminCtcRequestOutcomeEnum,
	refusalReason: z.string().nullable(),
	requestedAt: z.string(),
	decidedAt: z.string().nullable(),
})

export const AdminListCtcRequestsResultSchema = z.object({
	items: z.array(AdminCtcRequestSchema),
	total: z.number().int().nonnegative(),
	limit: z.number().int().positive().max(100),
	offset: z.number().int().nonnegative(),
})

export type AdminListCtcRequestsInput = z.infer<typeof AdminListCtcRequestsInputSchema>
export type AdminCtcRequest = z.infer<typeof AdminCtcRequestSchema>
export type AdminListCtcRequestsResult = z.infer<typeof AdminListCtcRequestsResultSchema>

export const ChatbotKnowledgeKindSchema = z.enum(["chunk", "quick_answer"])
export const ChatbotKnowledgeSourceSchema = z.enum(["manual", "ocr"])

export const ChatbotKnowledgeItemSchema = z.object({
	id: z.number().int().positive(),
	section: ChatbotSectionSchema,
	kind: ChatbotKnowledgeKindSchema,
	heading: z.string(),
	question: z.string().nullable(),
	answerText: z.string(),
	source: ChatbotKnowledgeSourceSchema,
	isFeatured: z.boolean(),
	createdAt: z.string(),
	updatedAt: z.string(),
})

/** Max chips shown in the chatbot widget's greeting — keeps the curated list intentional. */
export const CHATBOT_FEATURED_QUESTION_LIMIT = 3

export const AdminSetChatbotKnowledgeItemFeaturedSchema = z.object({
	id: z.coerce.number().int().positive(),
	isFeatured: z.boolean(),
})

export const AdminListChatbotKnowledgeInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(200).optional().default(25),
	offset: z.coerce.number().int().min(0).optional().default(0),
	section: ChatbotSectionSchema.optional(),
	kind: ChatbotKnowledgeKindSchema.optional(),
	q: z.string().trim().max(255).optional(),
})

export const AdminListChatbotKnowledgeResultSchema = z.object({
	items: z.array(ChatbotKnowledgeItemSchema),
	total: z.number().int().nonnegative(),
})

export const AdminChatbotKnowledgeItemIdSchema = z.object({
	id: z.coerce.number().int().positive(),
})

export const AdminCreateChatbotKnowledgeItemSchema = z.object({
	section: ChatbotSectionSchema,
	kind: ChatbotKnowledgeKindSchema,
	heading: z.string().trim().min(1).max(200),
	question: z.string().trim().min(1).max(300).nullable(),
	answerText: z.string().trim().min(1).max(4000),
})

export const AdminUpdateChatbotKnowledgeItemSchema = AdminCreateChatbotKnowledgeItemSchema.extend({
	id: z.coerce.number().int().positive(),
})

export const ChatbotMessageRoleSchema = z.enum(["user", "assistant"])
export const ChatbotMatchedViaSchema = z.enum(["quick_answer", "llm", "out_of_scope"]).nullable()

export const ChatbotConversationSummarySchema = z.object({
	id: z.number().int().positive(),
	sessionId: z.string(),
	ip: z.string(),
	startedAt: z.string(),
	lastMessageAt: z.string(),
	messageCount: z.number().int().nonnegative(),
})

export const ChatbotConversationMessageSchema = z.object({
	id: z.number().int().positive(),
	role: ChatbotMessageRoleSchema,
	content: z.string(),
	section: ChatbotSectionSchema.nullable(),
	matchedVia: ChatbotMatchedViaSchema,
	createdAt: z.string(),
})

export const ChatbotConversationDetailSchema = ChatbotConversationSummarySchema.extend({
	messages: z.array(ChatbotConversationMessageSchema),
})

export const AdminListChatbotConversationsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(200).optional().default(25),
	offset: z.coerce.number().int().min(0).optional().default(0),
})

export const AdminListChatbotConversationsResultSchema = z.object({
	items: z.array(ChatbotConversationSummarySchema),
	total: z.number().int().nonnegative(),
})

export const AdminChatbotConversationIdSchema = z.object({
	id: z.coerce.number().int().positive(),
})

export const ChatbotOcrStatusSchema = z.enum(["pending", "approved", "discarded"])

export const ChatbotOcrUploadSchema = z.object({
	id: z.number().int().positive(),
	extractedText: z.string().nullable(),
	status: ChatbotOcrStatusSchema,
	createdAt: z.string(),
})

export const AdminChatbotOcrExtractSchema = z.object({
	imageBase64: z.string().min(1).max(8_000_000),
	mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
})

export const AdminChatbotOcrUploadIdSchema = z.object({
	id: z.coerce.number().int().positive(),
})

export const AdminApproveChatbotOcrUploadSchema = z.object({
	id: z.coerce.number().int().positive(),
	section: ChatbotSectionSchema,
	kind: ChatbotKnowledgeKindSchema,
	heading: z.string().trim().min(1).max(200),
	question: z.string().trim().min(1).max(300).nullable(),
	editedText: z.string().trim().min(1).max(4000),
})

export const ChatbotDocumentSourceTypeSchema = z.enum(["docx", "markdown", "text"])

export const ChatbotDocumentUploadSchema = z.object({
	id: z.number().int().positive(),
	sourceType: ChatbotDocumentSourceTypeSchema,
	fileName: z.string().nullable(),
	extractedText: z.string().nullable(),
	status: ChatbotOcrStatusSchema,
	createdAt: z.string(),
})

export const AdminChatbotDocumentExtractSchema = z.object({
	fileBase64: z.string().min(1).max(8_000_000),
	mimeType: z.enum([
		"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		"text/markdown",
		"text/plain",
	]),
	fileName: z.string().trim().max(255).optional(),
})

export const AdminChatbotDocumentUploadIdSchema = z.object({
	id: z.coerce.number().int().positive(),
})

export const AdminApproveChatbotDocumentUploadSchema = z.object({
	id: z.coerce.number().int().positive(),
	section: ChatbotSectionSchema,
	kind: ChatbotKnowledgeKindSchema,
	heading: z.string().trim().min(1).max(200),
	question: z.string().trim().min(1).max(300).nullable(),
	editedText: z.string().trim().min(1).max(4000),
})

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

/** Inclusive Asia/Manila calendar dates (`YYYY-MM-DD`). */
export const AdminDailyDocumentAppointmentAnalyticsInputSchema = z.object({
	from: z.string().min(1),
	to: z.string().min(1),
})

export const AdminDailyDocumentAppointmentTrendPointSchema = z.object({
	date: z.string(),
	availableDocuments: z.number().int().nonnegative(),
	newDocuments: z.number().int().nonnegative(),
	notarizedDocuments: z.number().int().nonnegative(),
	cancelledAppointments: z.number().int().nonnegative(),
	declinedRequests: z.number().int().nonnegative(),
})

export const AdminDailyDocumentAppointmentAnalyticsSchema = z.object({
	/** Live open-pool documents waiting for a notary right now (not date-filtered). */
	currentlyAvailable: z.number().int().nonnegative(),
	totals: z.object({
		availableDocuments: z.number().int().nonnegative(),
		newDocuments: z.number().int().nonnegative(),
		notarizedDocuments: z.number().int().nonnegative(),
		cancelledAppointments: z.number().int().nonnegative(),
		declinedRequests: z.number().int().nonnegative(),
	}),
	trend: z.array(AdminDailyDocumentAppointmentTrendPointSchema),
})

/** Superadmin Top 10 ENPs by completed notarizations (registry acts). */
export const AdminEnpPerformancePeriodEnum = z.enum(["daily", "weekly", "monthly", "yearly"])

export const AdminTopEnpsByNotarizationsInputSchema = z.object({
	period: AdminEnpPerformancePeriodEnum.default("daily"),
})

export const AdminTopEnpByNotarizationsItemSchema = z.object({
	rank: z.number().int().positive(),
	userId: z.string(),
	name: z.string(),
	email: z.string().nullable(),
	completed: z.number().int().nonnegative(),
	priorCompleted: z.number().int().nonnegative(),
	/** Percent change vs prior period; null when prior is 0 and current > 0. */
	changePct: z.number().nullable(),
})

export const AdminTopEnpsByNotarizationsResultSchema = z.object({
	period: AdminEnpPerformancePeriodEnum,
	from: z.string(),
	to: z.string(),
	priorFrom: z.string(),
	priorTo: z.string(),
	items: z.array(AdminTopEnpByNotarizationsItemSchema),
})

export type ChatbotKnowledgeItem = z.infer<typeof ChatbotKnowledgeItemSchema>
export type AdminListChatbotKnowledgeInput = z.infer<typeof AdminListChatbotKnowledgeInputSchema>
export type AdminListChatbotKnowledgeResult = z.infer<typeof AdminListChatbotKnowledgeResultSchema>
export type AdminCreateChatbotKnowledgeItemInput = z.infer<
	typeof AdminCreateChatbotKnowledgeItemSchema
>
export type AdminUpdateChatbotKnowledgeItemInput = z.infer<
	typeof AdminUpdateChatbotKnowledgeItemSchema
>
export type AdminSetChatbotKnowledgeItemFeaturedInput = z.infer<
	typeof AdminSetChatbotKnowledgeItemFeaturedSchema
>
export type ChatbotConversationSummary = z.infer<typeof ChatbotConversationSummarySchema>
export type ChatbotConversationDetail = z.infer<typeof ChatbotConversationDetailSchema>
export type AdminListChatbotConversationsInput = z.infer<
	typeof AdminListChatbotConversationsInputSchema
>
export type AdminListChatbotConversationsResult = z.infer<
	typeof AdminListChatbotConversationsResultSchema
>

export type AdminCancellationAnalyticsInput = z.infer<typeof AdminCancellationAnalyticsInputSchema>
export type AdminCancellationAnalytics = z.infer<typeof AdminCancellationAnalyticsSchema>
export type AdminCancellationReasonBreakdown = z.infer<
	typeof AdminCancellationReasonBreakdownSchema
>
export type AdminCancellationRecentItem = z.infer<typeof AdminCancellationRecentItemSchema>
export type AdminDailyDocumentAppointmentAnalyticsInput = z.infer<
	typeof AdminDailyDocumentAppointmentAnalyticsInputSchema
>
export type AdminDailyDocumentAppointmentAnalytics = z.infer<
	typeof AdminDailyDocumentAppointmentAnalyticsSchema
>
export type AdminDailyDocumentAppointmentTrendPoint = z.infer<
	typeof AdminDailyDocumentAppointmentTrendPointSchema
>
export type AdminEnpPerformancePeriod = z.infer<typeof AdminEnpPerformancePeriodEnum>
export type AdminTopEnpsByNotarizationsInput = z.infer<typeof AdminTopEnpsByNotarizationsInputSchema>
export type AdminTopEnpByNotarizationsItem = z.infer<typeof AdminTopEnpByNotarizationsItemSchema>
export type AdminTopEnpsByNotarizationsResult = z.infer<
	typeof AdminTopEnpsByNotarizationsResultSchema
>
export type AdminAuditEvent = z.infer<typeof AdminAuditEventSchema>

export const AdminSalesLeadSchema = z.object({
	id: z.number().int().positive(),
	firstName: z.string(),
	lastName: z.string(),
	companyName: z.string(),
	title: z.string(),
	email: z.string().email(),
	phone: z.string().nullable(),
	helpTopic: SalesLeadHelpTopicSchema,
	helpDetails: z.string().nullable(),
	status: SalesLeadStatusSchema,
	enterpriseApplicationId: z.string().nullable().optional(),
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const AdminPreparedEnterpriseFormStatusSchema = z.enum([
	"prepared",
	"link_generated",
	"submitted",
])

export const AdminPreparedEnterpriseFormSummarySchema = z.object({
	id: z.string(),
	salesLeadId: z.number().int().positive().nullable(),
	conversationId: z.string().nullable(),
	status: AdminPreparedEnterpriseFormStatusSchema,
	companyName: z.string(),
	signatoryName: z.string(),
	email: z.string().nullable(),
	submittedApplicationId: z.string().nullable().optional(),
	createdAt: z.string(),
	updatedAt: z.string(),
	submittedAt: z.string().nullable(),
})

export const AdminListSalesLeadsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(200).optional().default(25),
	offset: z.coerce.number().int().min(0).optional().default(0),
	status: SalesLeadStatusSchema.optional(),
	helpTopic: SalesLeadHelpTopicSchema.optional(),
	q: z.string().trim().max(255).optional(),
})

export const AdminListSalesLeadsResultSchema = z.object({
	items: z.array(AdminSalesLeadSchema),
	preparedEnterpriseForms: z.array(AdminPreparedEnterpriseFormSummarySchema).default([]),
	total: z.number().int().nonnegative(),
})

export const AdminSalesLeadIdSchema = z.object({
	id: z.coerce.number().int().positive(),
})

export const AdminUpdateSalesLeadStatusSchema = z.object({
	id: z.coerce.number().int().positive(),
	status: SalesLeadStatusSchema,
})

export type AdminListSalesLeadsInput = z.infer<typeof AdminListSalesLeadsInputSchema>
export type AdminListSalesLeadsResult = z.infer<typeof AdminListSalesLeadsResultSchema>
export type AdminPreparedEnterpriseFormSummary = z.infer<
	typeof AdminPreparedEnterpriseFormSummarySchema
>
export type AdminSalesLead = z.infer<typeof AdminSalesLeadSchema>
export type AdminUpdateSalesLeadStatusInput = z.infer<typeof AdminUpdateSalesLeadStatusSchema>

export const AdminPartnerOrderSchema = z.object({
	id: z.number().int().positive(),
	fullLegalBusinessName: z.string(),
	businessType: PartnerOrderBusinessTypeSchema,
	businessTypeOther: z.string().nullable(),
	address: z.string(),
	authorizedRepresentative: z.string(),
	email: z.string().email(),
	mobile: z.string(),
	effectiveDate: z.string(),
	initialTerm: PartnerOrderInitialTermSchema,
	initialTermOther: z.string().nullable(),
	includeWhiteLabel: z.boolean(),
	whiteLabelPreferredDomain: z.string().nullable(),
	whiteLabelDomainManagement: PartnerOrderDomainManagementSchema.nullable(),
	whiteLabelServiceDescription: z.string().nullable(),
	includeApiIntegration: z.boolean(),
	apiSystemForIntegration: z.string().nullable(),
	apiHostingType: PartnerOrderHostingSchema.nullable(),
	apiPreferredDomain: z.string().nullable(),
	apiDomainManagement: PartnerOrderDomainManagementSchema.nullable(),
	apiServiceDescription: z.string().nullable(),
	status: PartnerOrderStatusSchema,
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const AdminListPartnerOrdersInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(200).optional().default(25),
	offset: z.coerce.number().int().min(0).optional().default(0),
	status: PartnerOrderStatusSchema.optional(),
	q: z.string().trim().max(255).optional(),
})

export const AdminListPartnerOrdersResultSchema = z.object({
	items: z.array(AdminPartnerOrderSchema),
	total: z.number().int().nonnegative(),
})

export const AdminPartnerOrderIdSchema = z.object({
	id: z.coerce.number().int().positive(),
})

export const AdminUpdatePartnerOrderStatusSchema = z.object({
	id: z.coerce.number().int().positive(),
	status: PartnerOrderStatusSchema,
})

export type AdminListPartnerOrdersInput = z.infer<typeof AdminListPartnerOrdersInputSchema>
export type AdminListPartnerOrdersResult = z.infer<typeof AdminListPartnerOrdersResultSchema>
export type AdminPartnerOrder = z.infer<typeof AdminPartnerOrderSchema>
export type AdminUpdatePartnerOrderStatusInput = z.infer<typeof AdminUpdatePartnerOrderStatusSchema>

export const AdminEnpPartnerApplicationSchema = z.object({
	id: z.number().int().positive(),
	fullName: z.string(),
	commissionName: z.string(),
	dateOfBirth: z.string(),
	mobileNumber: z.string(),
	email: z.string(),
	residentialAddress: z.string(),
	rollNumber: z.string(),
	ibpChapter: z.string(),
	ibpMembershipNo: z.string(),
	ptrNo: z.string(),
	mcleComplianceNo: z.string(),
	lawOffice: z.string(),
	lawOfficeAddress: z.string(),
	yearsInPractice: z.string(),
	commissionedNotary: EnpPartnerApplicationYesNoSchema,
	electronicNotaryStatus: EnpPartnerApplicationEnpStatusSchema,
	notarialCommissionNo: z.string().nullable(),
	commissionDateIssued: z.string().nullable(),
	commissionValidUntil: z.string().nullable(),
	affiliatedWithEnf: EnpPartnerApplicationYesNoSchema,
	enfName: z.string().nullable(),
	enfAccreditation: z.string().nullable(),
	subOrgId: z.string().nullable().optional(),
	subOrgName: z.string().nullable().optional(),
	hasElectronicSeal: EnpPartnerApplicationYesNoSchema,
	serviceCoverage: z.array(z.string()),
	availability: z.array(z.string()),
	interests: z.array(z.string()),
	interestOther: z.string().nullable(),
	clientCoverage: z.array(z.string()),
	clientCoverageOther: z.string().nullable(),
	documents: z.array(z.string()),
	documentsOther: z.string().nullable(),
	applicantFullName: z.string(),
	signature: z.string(),
	declarationDate: z.string(),
	acceptedDeclaration: z.boolean(),
	status: EnpPartnerApplicationStatusSchema,
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const AdminListEnpPartnerApplicationsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(20),
	offset: z.coerce.number().int().min(0).default(0),
	status: EnpPartnerApplicationStatusSchema.optional(),
	q: z.string().max(255).optional(),
	subOrgId: z.string().min(1).optional(),
})

export const AdminListEnpPartnerApplicationsResultSchema = z.object({
	items: z.array(AdminEnpPartnerApplicationSchema),
	total: z.number().int().nonnegative(),
})

export const AdminEnpPartnerApplicationIdSchema = z.object({
	id: z.coerce.number().int().positive(),
})

export const AdminUpdateEnpPartnerApplicationStatusSchema = z.object({
	id: z.number().int().positive(),
	status: EnpPartnerApplicationStatusSchema,
})

export type AdminListEnpPartnerApplicationsInput = z.infer<
	typeof AdminListEnpPartnerApplicationsInputSchema
>
export type AdminListEnpPartnerApplicationsResult = z.infer<
	typeof AdminListEnpPartnerApplicationsResultSchema
>
export type AdminEnpPartnerApplication = z.infer<typeof AdminEnpPartnerApplicationSchema>
export type AdminUpdateEnpPartnerApplicationStatusInput = z.infer<
	typeof AdminUpdateEnpPartnerApplicationStatusSchema
>

export const AdminTokenTransactionEntryTypeEnum = z.enum([
	"purchase",
	"signup_bonus",
	"kyc",
	"session_fee",
	"session_liveness",
	"session_documents",
	"session_livekit",
	"session_kyc",
	"session_time",
	"debt_repay",
	"wallet_migration",
	"cancel_credit",
	"cancel_credit_migration",
	"quote_apply",
	"quote_apply_reversal",
	"hearing_apply",
	"sub_org_grant",
	"storage_upgrade",
	"ren_reschedule",
	"enp_full_cancellation",
	"enp_reschedule",
	"notarial_request_processing",
	"voucher_redeem",
	"billeroo_sync",
	"postpaid_settlement",
	"signup_bonus_forfeit",
	"admin_grant",
])

/** Admin list filter — session charges by kind (legacy session_fee still supported). */
export const AdminTokenTransactionFilterEnum = z.enum([
	"purchase",
	"signup_bonus",
	"kyc",
	"session_liveness",
	"session_documents",
	"session_livekit",
	"session_kyc",
	"session_time",
	"debt_repay",
	"wallet_migration",
	"cancel_credit",
	"cancel_credit_migration",
	"quote_apply",
	"quote_apply_reversal",
	"hearing_apply",
	"sub_org_grant",
	"storage_upgrade",
	"ren_reschedule",
	"enp_full_cancellation",
	"enp_reschedule",
	"notarial_request_processing",
	"voucher_redeem",
	"billeroo_sync",
	"postpaid_settlement",
	"signup_bonus_forfeit",
	"admin_grant",
])

/** Complimentary free Qredits only (bonus bucket) — not purchased/prepaid inventory. */
export const AdminGrantFreeQreditsWorkspaceEnum = z.enum(["personal", "firm"])

export const AdminListTokenTransactionsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(200).optional().default(50),
	offset: z.coerce.number().int().min(0).optional().default(0),
	entryType: AdminTokenTransactionFilterEnum.optional(),
	/** Case-insensitive match on user name or email. */
	q: z.string().trim().max(200).optional(),
})

export const AdminTokenTransactionSchema = z.object({
	id: z.string(),
	createdAt: z.string(),
	userId: z.string(),
	userName: z.string(),
	userEmail: z.string(),
	entryType: AdminTokenTransactionEntryTypeEnum,
	/** Legacy session_fee rows may be expanded into parts in the admin UI. */
	sessionPart: z.enum(["liveness", "documents", "livekit", "time"]).nullable().optional(),
	amountTokens: z.number().int(),
	balanceAfterTokens: z.number().int(),
	livenessTokens: z.number().int().nonnegative().nullable().optional(),
	documentTokens: z.number().int().nonnegative().nullable().optional(),
	appointmentId: z.string().nullable(),
	paymentIntentId: z.string().nullable(),
	hypervergeTransactionId: z.string().nullable(),
	/** Present on admin_grant / free Qredit credits when stored in ledger metadata. */
	reason: z.string().nullable().optional(),
	workspace: AdminGrantFreeQreditsWorkspaceEnum.nullable().optional(),
	adminActorId: z.string().nullable().optional(),
})

export const AdminListTokenTransactionsResultSchema = z.object({
	items: z.array(AdminTokenTransactionSchema),
	total: z.number().int().nonnegative(),
})

export type AdminListTokenTransactionsInput = z.infer<typeof AdminListTokenTransactionsInputSchema>
export type AdminTokenTransaction = z.infer<typeof AdminTokenTransactionSchema>
export type AdminListTokenTransactionsResult = z.infer<
	typeof AdminListTokenTransactionsResultSchema
>
export type AdminTokenTransactionFilter = z.infer<typeof AdminTokenTransactionFilterEnum>

export type AdminUser = z.infer<typeof AdminUserSchema>
export type AdminListUsersInput = z.infer<typeof AdminListUsersInputSchema>
export type AdminListUsersResult = z.infer<typeof AdminListUsersResultSchema>
export type AdminUserSummary = z.infer<typeof AdminUserSummarySchema>
export type SecretaryKind = z.infer<typeof SecretaryKindEnum>
export type AdminSecretary = z.infer<typeof AdminSecretarySchema>
export type AdminCreateSecretaryInput = z.input<typeof AdminCreateSecretaryInputSchema>
export type AdminCreateSecretaryResult = z.infer<typeof AdminCreateSecretaryResultSchema>
export type AdminDashboardStats = z.infer<typeof AdminDashboardStatsSchema>
export type AdminIdentityAudit = z.infer<typeof AdminIdentityAuditSchema>
export type AdminSyncIdentityAuditResult = z.infer<typeof AdminSyncIdentityAuditResultSchema>
export type AdminNotifyIdentityAuditResult = z.infer<typeof AdminNotifyIdentityAuditResultSchema>
export type AdminApproveIdentityAuditInput = z.infer<typeof AdminApproveIdentityAuditSchema>
export type AdminApproveIdentityAuditResult = z.infer<typeof AdminApproveIdentityAuditResultSchema>
export type AdminScSyncStatus = z.infer<typeof AdminScSyncStatusSchema>
export type AdminSyncQlearnEnpProfilesResult = z.infer<
	typeof AdminSyncQlearnEnpProfilesResultSchema
>
export type AdminDoconchainParentOrg = z.infer<typeof AdminDoconchainParentOrgSchema>
export type AdminDoconchainSubOrg = z.infer<typeof AdminDoconchainSubOrgSchema>
export type AdminDoconchainSubOrgCreateResult = z.infer<
	typeof AdminDoconchainSubOrgCreateResultSchema
>
export type AdminDoconchainSubOrgCredentials = z.infer<
	typeof AdminDoconchainSubOrgCredentialsSchema
>
export type AdminDoconchainSubOrgSecretReveal = z.infer<
	typeof AdminDoconchainSubOrgSecretRevealSchema
>
export type AdminDoconchainTransferCreditsResult = z.infer<
	typeof AdminDoconchainTransferCreditsResultSchema
>
export type AdminDoconchainSubOrgInvite = z.infer<typeof AdminDoconchainSubOrgInviteSchema>
export type AdminResendSubOrgAdminInvite = z.infer<typeof AdminResendSubOrgAdminInviteSchema>
export type AdminResendSubOrgAdminInviteResult = z.infer<
	typeof AdminResendSubOrgAdminInviteResultSchema
>
export type AdminSubOrgUpdate = z.infer<typeof AdminSubOrgUpdateSchema>
export type AdminInviteFirmClient = z.infer<typeof AdminInviteFirmClientSchema>
export type AdminFirmClientInvite = z.infer<typeof AdminFirmClientInviteSchema>
export type AdminListFirmClientInvites = z.infer<typeof AdminListFirmClientInvitesSchema>
export type AdminResendFirmClientInvite = z.infer<typeof AdminResendFirmClientInviteSchema>
export type AdminResendFirmClientInviteResult = z.infer<
	typeof AdminResendFirmClientInviteResultSchema
>
export type AdminDoconchainSubOrgType = z.infer<typeof AdminDoconchainSubOrgTypeSchema>
export type AdminDoconchainMovedMember = z.infer<typeof AdminDoconchainMovedMemberSchema>
export type AdminDoconchainOrgMember = z.infer<typeof AdminDoconchainOrgMemberSchema>
export type AdminDoconchainSubOrgMember = z.infer<typeof AdminDoconchainSubOrgMemberSchema>
export type AdminDoconchainParentOrgSyncItem = z.infer<
	typeof AdminDoconchainParentOrgSyncItemSchema
>
export type AdminDoconchainParentOrgSyncResult = z.infer<
	typeof AdminDoconchainParentOrgSyncResultSchema
>
export type ChatbotOcrUpload = z.infer<typeof ChatbotOcrUploadSchema>
export type AdminChatbotOcrExtractInput = z.infer<typeof AdminChatbotOcrExtractSchema>
export type AdminApproveChatbotOcrUploadInput = z.infer<typeof AdminApproveChatbotOcrUploadSchema>
export type ChatbotDocumentUpload = z.infer<typeof ChatbotDocumentUploadSchema>
export type AdminChatbotDocumentExtractInput = z.infer<typeof AdminChatbotDocumentExtractSchema>
export type AdminApproveChatbotDocumentUploadInput = z.infer<
	typeof AdminApproveChatbotDocumentUploadSchema
>

/** Integration API key scopes for external `/external/*` routes. */
export const IntegrationApiKeyScopeEnum = z.enum(["enps:read", "notarization", "billing:read"])

const PartnerRedirectUriSchema = z
	.string()
	.trim()
	.url()
	.max(2000)
	.refine(value => {
		try {
			const url = new URL(value)
			if (url.hash) return false
			if (url.protocol === "https:") return true
			return (
				url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1")
			)
		} catch {
			return false
		}
	}, "Redirect URIs must be https (http allowed only for localhost) and have no fragment")

const PartnerWebhookUrlSchema = z
	.string()
	.trim()
	.url()
	.max(2000)
	.refine(value => {
		try {
			const url = new URL(value)
			return (
				url.protocol === "https:" ||
				(url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1"))
			)
		} catch {
			return false
		}
	}, "Webhook URL must be https (http allowed only for localhost)")

export const AdminIntegrationApiKeySchema = z.object({
	id: z.string().min(1),
	name: z.string().min(1).max(120),
	keyPrefix: z.string().min(1),
	scopes: z.array(IntegrationApiKeyScopeEnum).min(1),
	/** Allowed `/connect` redirect URIs (exact match). */
	redirectUris: z.array(z.string()),
	webhookUrl: z.string().nullable(),
	hasWebhookSecret: z.boolean(),
	/** Partner endpoint receiving notarized PDFs (`{dmsDocumentId}` placeholder allowed). */
	documentReturnUrl: z.string().nullable(),
	hasDocumentReturnApiKey: z.boolean(),
	/** True when encrypted plaintext is stored and can be revealed. */
	hasRevealableKey: z.boolean(),
	createdByUserId: z.string().nullable(),
	lastUsedAt: z.string().datetime({ offset: true }).nullable(),
	expiresAt: z.string().datetime({ offset: true }).nullable(),
	revokedAt: z.string().datetime({ offset: true }).nullable(),
	createdAt: z.string().datetime({ offset: true }),
	updatedAt: z.string().datetime({ offset: true }),
})

export const AdminCreateIntegrationApiKeyInputSchema = z.object({
	name: z.string().trim().min(1).max(120),
	scopes: z.array(IntegrationApiKeyScopeEnum).min(1).optional().default(["enps:read"]),
	/** Optional ISO expiry; omit for non-expiring keys. */
	expiresAt: z.string().datetime({ offset: true }).optional(),
	redirectUris: z.array(PartnerRedirectUriSchema).max(20).optional().default([]),
	webhookUrl: PartnerWebhookUrlSchema.optional(),
})

export const AdminCreateIntegrationApiKeyResultSchema = AdminIntegrationApiKeySchema.extend({
	/** Plaintext key — also returned on create for convenience. */
	apiKey: z.string().min(16),
	/** Plaintext webhook signing secret, returned when a webhook URL was configured. */
	webhookSecret: z.string().nullable(),
})

export const AdminUpdateIntegrationApiKeyInputSchema = z.object({
	id: z.string().min(1),
	name: z.string().trim().min(1).max(120).optional(),
	scopes: z.array(IntegrationApiKeyScopeEnum).min(1).optional(),
	redirectUris: z.array(PartnerRedirectUriSchema).max(20).optional(),
	/** `null` clears the webhook. */
	webhookUrl: PartnerWebhookUrlSchema.nullable().optional(),
	/** `null` clears it. `{dmsDocumentId}` is replaced with the partner's document id. */
	documentReturnUrl: PartnerWebhookUrlSchema.nullable().optional(),
	/** Partner-issued API key sent with document returns; `null` clears it. Write-only. */
	documentReturnApiKey: z.string().trim().min(8).max(500).nullable().optional(),
})

export const AdminRotateIntegrationWebhookSecretInputSchema = z.object({
	id: z.string().min(1),
})

export const AdminRotateIntegrationWebhookSecretResultSchema = z.object({
	id: z.string().min(1),
	webhookSecret: z.string().min(16),
})

export const AdminListIntegrationApiKeysResultSchema = z.object({
	items: z.array(AdminIntegrationApiKeySchema),
})

export const AdminRevokeIntegrationApiKeyInputSchema = z.object({
	id: z.string().min(1),
})

export const AdminRevealIntegrationApiKeyInputSchema = z.object({
	id: z.string().min(1),
})

export const AdminRevealIntegrationApiKeyResultSchema = z.object({
	id: z.string().min(1),
	name: z.string().min(1),
	apiKey: z.string().min(16),
})

export type AdminIntegrationApiKey = z.infer<typeof AdminIntegrationApiKeySchema>
export type AdminCreateIntegrationApiKeyInput = z.infer<
	typeof AdminCreateIntegrationApiKeyInputSchema
>
export type AdminCreateIntegrationApiKeyResult = z.infer<
	typeof AdminCreateIntegrationApiKeyResultSchema
>
export type AdminListIntegrationApiKeysResult = z.infer<
	typeof AdminListIntegrationApiKeysResultSchema
>
export type AdminRevokeIntegrationApiKeyInput = z.infer<
	typeof AdminRevokeIntegrationApiKeyInputSchema
>
export type AdminRevealIntegrationApiKeyInput = z.infer<
	typeof AdminRevealIntegrationApiKeyInputSchema
>
export type AdminRevealIntegrationApiKeyResult = z.infer<
	typeof AdminRevealIntegrationApiKeyResultSchema
>
export type AdminUpdateIntegrationApiKeyInput = z.infer<
	typeof AdminUpdateIntegrationApiKeyInputSchema
>
export type AdminRotateIntegrationWebhookSecretResult = z.infer<
	typeof AdminRotateIntegrationWebhookSecretResultSchema
>

export const AdminGrantQreditsToEnpInputSchema = z.object({
	enpUserId: z.string().min(1),
	tokens: z.coerce.number().int().positive().max(100_000),
	reason: z.string().trim().min(1).max(500).optional(),
	/** Wallet that receives the free Qredits. Defaults to personal when omitted. */
	workspace: AdminGrantFreeQreditsWorkspaceEnum.optional(),
})

export const AdminGrantQreditsToEnpResultSchema = z.object({
	ok: z.literal(true),
	enpAvailableTokens: z.number().int(),
	ledgerEntryId: z.string(),
	workspace: AdminGrantFreeQreditsWorkspaceEnum,
	workspaceSubOrgId: z.string(),
})

export type AdminGrantQreditsToEnpInput = z.infer<typeof AdminGrantQreditsToEnpInputSchema>
export type AdminGrantQreditsToEnpResult = z.infer<typeof AdminGrantQreditsToEnpResultSchema>

/** Free / bonus Qredit balances across ENP wallets (accounting + super admin). */
export const AdminListFreeQreditsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(200).optional().default(50),
	offset: z.coerce.number().int().min(0).optional().default(0),
	/** Case-insensitive match on ENP name or email. */
	q: z.string().trim().max(200).optional(),
	/** When true, include wallets with bonus_tokens = 0. Default: only holders. */
	includeZero: z
		.union([z.boolean(), z.enum(["true", "false"])])
		.optional()
		.transform(value => value === true || value === "true"),
	workspace: AdminGrantFreeQreditsWorkspaceEnum.optional(),
})

export const AdminFreeQreditBalanceItemSchema = z.object({
	userId: z.string(),
	userName: z.string(),
	userEmail: z.string(),
	workspaceSubOrgId: z.string(),
	workspaceName: z.string(),
	workspaceKind: AdminGrantFreeQreditsWorkspaceEnum,
	bonusTokens: z.number().int(),
	availableTokens: z.number().int(),
	purchasedTokens: z.number().int(),
	/** Lifetime sum of admin_grant credits (amount_tokens > 0). */
	lifetimeAdminGranted: z.number().int().nonnegative(),
	/** Lifetime sum of other bonus-source credits (signup, voucher, sub_org_grant, cancel_credit). */
	lifetimeOtherBonusCredits: z.number().int().nonnegative(),
})

export const AdminListFreeQreditsResultSchema = z.object({
	items: z.array(AdminFreeQreditBalanceItemSchema),
	total: z.number().int().nonnegative(),
})

export type AdminListFreeQreditsInput = z.infer<typeof AdminListFreeQreditsInputSchema>
export type AdminFreeQreditBalanceItem = z.infer<typeof AdminFreeQreditBalanceItemSchema>
export type AdminListFreeQreditsResult = z.infer<typeof AdminListFreeQreditsResultSchema>

export const AdminListFreeQreditUsageInputSchema = z
	.object({
		period: z.enum(["today", "yesterday", "month", "all", "custom"]).optional().default("month"),
		from: z.string().datetime({ offset: true }).optional(),
		to: z.string().datetime({ offset: true }).optional(),
		limit: z.coerce.number().int().min(1).max(200).optional().default(50),
		offset: z.coerce.number().int().min(0).optional().default(0),
		q: z.string().trim().max(200).optional(),
		workspace: AdminGrantFreeQreditsWorkspaceEnum.optional(),
	})
	.superRefine((input, ctx) => {
		if (input.period !== "custom") return
		if (!input.from || !input.to) {
			ctx.addIssue({
				code: "custom",
				message: "`from` and `to` are required when period is custom",
				path: input.from ? ["to"] : ["from"],
			})
			return
		}
		if (new Date(input.from) >= new Date(input.to)) {
			ctx.addIssue({ code: "custom", message: "`from` must be before `to`", path: ["to"] })
		}
	})

export const AdminFreeQreditUsageItemSchema = z.object({
	userId: z.string(),
	userName: z.string(),
	userEmail: z.string(),
	workspaceSubOrgId: z.string(),
	workspaceName: z.string(),
	workspaceKind: AdminGrantFreeQreditsWorkspaceEnum,
	bonusTokens: z.number().int(),
	freeQreditsSpent: z.number().int().nonnegative(),
	purchasedQreditsSpent: z.number().int().nonnegative(),
	adminGrantedInPeriod: z.number().int().nonnegative(),
})

export const AdminListFreeQreditUsageResultSchema = z.object({
	period: z.object({
		preset: z.enum(["today", "yesterday", "month", "all", "custom"]),
		from: z.string().datetime({ offset: true }),
		to: z.string().datetime({ offset: true }),
	}),
	items: z.array(AdminFreeQreditUsageItemSchema),
	total: z.number().int().nonnegative(),
	overall: z.object({
		freeQreditsSpent: z.number().int().nonnegative(),
		purchasedQreditsSpent: z.number().int().nonnegative(),
		adminGranted: z.number().int().nonnegative(),
		enpWalletCount: z.number().int().nonnegative(),
	}),
})

export type AdminListFreeQreditUsageInput = z.infer<typeof AdminListFreeQreditUsageInputSchema>
export type AdminFreeQreditUsageItem = z.infer<typeof AdminFreeQreditUsageItemSchema>
export type AdminListFreeQreditUsageResult = z.infer<typeof AdminListFreeQreditUsageResultSchema>

/** Accounting / admin ENP Qredit usage tracking. */
export const AdminQreditUsagePeriodPresetEnum = z.enum([
	"today",
	"yesterday",
	"month",
	"all",
	"custom",
])

const AdminQreditUsageQueryBooleanSchema = z
	.union([z.boolean(), z.enum(["true", "false"])])
	.optional()
	.transform(value => value === true || value === "true")

const AdminQreditUsageBaseFiltersSchema = z.object({
	period: AdminQreditUsagePeriodPresetEnum.optional().default("month"),
	/** Inclusive start when `period` is `custom` (ISO datetime with offset). */
	from: z.string().datetime({ offset: true }).optional(),
	/** Exclusive end when `period` is `custom` (ISO datetime with offset). */
	to: z.string().datetime({ offset: true }).optional(),
	enpId: z.string().min(1).optional(),
	subOrgId: z.string().min(1).optional(),
	service: z
		.enum(["IEN", "REN", "HYBRID", "CONSULTATION", "COMMISSION_HEARING", "KYC", "OTHER"])
		.optional(),
	includeUnfinished: AdminQreditUsageQueryBooleanSchema,
	/** Case-insensitive match on ENP name, email, roll number, or user id. */
	q: z.string().trim().max(200).optional(),
})

const adminQreditUsagePeriodRefine = (
	input: { period: z.infer<typeof AdminQreditUsagePeriodPresetEnum>; from?: string; to?: string },
	ctx: z.RefinementCtx
) => {
	if (input.period !== "custom") return
	if (!input.from || !input.to) {
		ctx.addIssue({
			code: "custom",
			message: "`from` and `to` are required when period is custom",
			path: input.from ? ["to"] : ["from"],
		})
		return
	}
	if (new Date(input.from) >= new Date(input.to)) {
		ctx.addIssue({ code: "custom", message: "`from` must be before `to`", path: ["to"] })
	}
}

export const AdminGetQreditUsageSummaryInputSchema = AdminQreditUsageBaseFiltersSchema.extend({
	page: z.coerce.number().int().min(0).optional().default(0),
	limit: z.coerce.number().int().min(1).max(100).optional().default(10),
}).superRefine(adminQreditUsagePeriodRefine)

export const AdminListQreditUsageInputSchema = AdminQreditUsageBaseFiltersSchema.extend({
	page: z.coerce.number().int().min(0).optional().default(0),
	limit: z.coerce.number().int().min(1).max(500).optional().default(100),
}).superRefine(adminQreditUsagePeriodRefine)

export const AdminQreditUsageOverallSchema = z.object({
	enpCount: z.number().int().nonnegative(),
	qredits: z.number().int(),
	amountPhp: z.number().int(),
	prepaidQredits: z.number().int(),
	prepaidAmountPhp: z.number().int(),
	postpaidQredits: z.number().int().nonnegative(),
	postpaidAmountPhp: z.number().int().nonnegative(),
	byService: z.array(
		z.object({
			service: z.enum([
				"IEN",
				"REN",
				"HYBRID",
				"CONSULTATION",
				"COMMISSION_HEARING",
				"KYC",
				"OTHER",
			]),
			sessions: z.number().int().nonnegative(),
			qredits: z.number().int(),
			amountPhp: z.number().int(),
			postpaidQredits: z.number().int().nonnegative(),
			charges: z.array(
				z.object({
					chargeType: z.string(),
					chargeLabel: z.string(),
					count: z.number().int().nonnegative(),
					qredits: z.number().int(),
					amountPhp: z.number().int(),
				})
			),
		})
	),
})

export const AdminQreditUsageSummaryResultSchema = z.object({
	period: z.object({
		preset: AdminQreditUsagePeriodPresetEnum,
		from: z.string().datetime({ offset: true }),
		to: z.string().datetime({ offset: true }),
	}),
	phpPerQredit: z.number().int().positive(),
	overall: AdminQreditUsageOverallSchema,
	page: z.number().int().nonnegative(),
	limit: z.number().int().positive(),
	itemsTotal: z.number().int().nonnegative(),
	items: z.array(
		z.object({
			enp: z.object({
				id: z.string().min(1),
				name: z.string(),
				email: z.string().email(),
				rollNo: z.string().nullable(),
			}),
			totals: z.object({
				qredits: z.number().int(),
				amountPhp: z.number().int(),
				prepaidQredits: z.number().int(),
				prepaidAmountPhp: z.number().int(),
				postpaidQredits: z.number().int().nonnegative(),
				postpaidAmountPhp: z.number().int().nonnegative(),
			}),
			byService: AdminQreditUsageOverallSchema.shape.byService,
		})
	),
})

export const AdminListQreditUsageResultSchema = z.object({
	period: z.object({
		preset: AdminQreditUsagePeriodPresetEnum,
		from: z.string().datetime({ offset: true }),
		to: z.string().datetime({ offset: true }),
	}),
	phpPerQredit: z.number().int().positive(),
	items: z.array(
		z.object({
			id: z.string().min(1),
			chargedAt: z.string().datetime({ offset: true }),
			billableAt: z.string().datetime({ offset: true }),
			enp: z.object({
				id: z.string().min(1),
				name: z.string(),
				email: z.string().email(),
				rollNo: z.string().nullable(),
			}),
			workspace: z
				.object({
					id: z.string().min(1),
					name: z.string(),
					kind: z.enum(["personal", "firm"]),
				})
				.nullable(),
			service: z.enum([
				"IEN",
				"REN",
				"HYBRID",
				"CONSULTATION",
				"COMMISSION_HEARING",
				"KYC",
				"OTHER",
			]),
			chargeType: z.string(),
			chargeLabel: z.string(),
			qredits: z.number().int(),
			amountPhp: z.number().int(),
			postpaidQredits: z.number().int().nonnegative(),
			appointment: z
				.object({
					id: z.string().min(1),
					title: z.string().nullable(),
					status: z.string(),
					scheduledAt: z.string().datetime({ offset: true }),
					durationMinutes: z.number().int().nullable(),
					completedAt: z.string().datetime({ offset: true }).nullable(),
					sessionMode: z.enum(["remote", "in_person", "hybrid"]),
					purpose: z.enum(["notarization", "consultation"]),
					notarizationType: z.string(),
					signerCount: z.number().int().nullable(),
					client: z
						.object({ id: z.string().min(1), name: z.string(), email: z.string() })
						.nullable(),
				})
				.nullable(),
		})
	),
	total: z.number().int().nonnegative(),
	page: z.number().int().min(0),
	limit: z.number().int().min(1).max(500),
})

export type AdminQreditUsagePeriodPreset = z.infer<typeof AdminQreditUsagePeriodPresetEnum>
export type AdminGetQreditUsageSummaryInput = z.infer<typeof AdminGetQreditUsageSummaryInputSchema>
export type AdminListQreditUsageInput = z.infer<typeof AdminListQreditUsageInputSchema>
export type AdminQreditUsageOverall = z.infer<typeof AdminQreditUsageOverallSchema>
export type AdminQreditUsageSummaryResult = z.infer<typeof AdminQreditUsageSummaryResultSchema>
export type AdminListQreditUsageResult = z.infer<typeof AdminListQreditUsageResultSchema>

/**
 * RON-124 — read-only oversight of Certified True Copy requests (current flow). Admins see who
 * asked, which record, the originating ENP and the stage; only that ENP can act on a request.
 */
export const AdminListCtcReviewRequestsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(50),
	offset: z.coerce.number().int().min(0).default(0),
	stage: CtcStageEnum.optional(),
})

export const AdminCtcReviewRequestSchema = z.object({
	id: z.string(),
	referenceNo: z.string(),
	stage: CtcStageEnum,
	enpUserId: z.string().nullable(),
	enpName: z.string(),
	requesterUserId: z.string(),
	requesterName: z.string(),
	registryActId: z.string().nullable(),
	registryActTitle: z.string().nullable(),
	entryNumber: z.string().nullable(),
	feePhp: z.number().nullable(),
	requestedAt: z.string(),
	decidedAt: z.string().nullable(),
	releasedAt: z.string().nullable(),
})

export const AdminListCtcReviewRequestsResultSchema = z.object({
	items: z.array(AdminCtcReviewRequestSchema),
	total: z.number().int().nonnegative(),
	limit: z.number().int().positive().max(100),
	offset: z.number().int().nonnegative(),
})

export type AdminListCtcReviewRequestsInput = z.infer<typeof AdminListCtcReviewRequestsInputSchema>
export type AdminCtcReviewRequest = z.infer<typeof AdminCtcReviewRequestSchema>
export type AdminListCtcReviewRequestsResult = z.infer<
	typeof AdminListCtcReviewRequestsResultSchema
>

/** Super-admin DocOnChain → local verify backfill readiness. */
export const AdminNotarizedDocumentReadinessEnum = z.enum([
	"ready",
	"needs_code",
	"needs_archive",
	"needs_both",
])

export const AdminListNotarizedDocumentsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(25),
	offset: z.coerce.number().int().min(0).default(0),
	readiness: AdminNotarizedDocumentReadinessEnum.or(z.literal("all")).default("all"),
	q: z.string().trim().max(200).optional(),
})

export const AdminNotarizedDocumentRowSchema = z.object({
	quicksignProjectId: z.string(),
	title: z.string(),
	status: z.string(),
	completedAt: z.string().nullable(),
	enpUserId: z.string(),
	enpName: z.string(),
	enpEmail: z.string().nullable(),
	doconchainProjectUuid: z.string(),
	actId: z.string().nullable(),
	actNumber: z.string().nullable(),
	documentCode: z.string().nullable(),
	notarizedFileObjectId: z.string().nullable(),
	sha256: z.string().nullable(),
	hasArchivedPdf: z.boolean(),
	hasDocumentCode: z.boolean(),
	readiness: AdminNotarizedDocumentReadinessEnum,
})

export const AdminListNotarizedDocumentsResultSchema = z.object({
	items: z.array(AdminNotarizedDocumentRowSchema),
	total: z.number().int().nonnegative(),
	limit: z.number().int().min(1),
	offset: z.number().int().min(0),
	counts: z.object({
		all: z.number().int().nonnegative(),
		ready: z.number().int().nonnegative(),
		needs_code: z.number().int().nonnegative(),
		needs_archive: z.number().int().nonnegative(),
		needs_both: z.number().int().nonnegative(),
	}),
})

export const AdminBackfillNotarizedDocumentInputSchema = z.object({
	quicksignProjectId: z.string().min(1),
})

export const AdminBackfillNotarizedDocumentResultSchema = z.object({
	ok: z.literal(true),
	row: AdminNotarizedDocumentRowSchema,
	archived: z.boolean(),
	codeFetched: z.boolean(),
	message: z.string(),
})

export const AdminBackfillNotarizedDocumentsBatchInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(25).default(10),
	readiness: z
		.enum(["needs_code", "needs_archive", "needs_both", "incomplete"])
		.default("incomplete"),
})

export const AdminBackfillNotarizedDocumentsBatchResultSchema = z.object({
	ok: z.literal(true),
	processed: z.number().int().nonnegative(),
	succeeded: z.number().int().nonnegative(),
	failed: z.number().int().nonnegative(),
	results: z.array(
		z.object({
			quicksignProjectId: z.string(),
			ok: z.boolean(),
			message: z.string(),
			readiness: AdminNotarizedDocumentReadinessEnum.nullable(),
		})
	),
})

export type AdminNotarizedDocumentReadiness = z.infer<typeof AdminNotarizedDocumentReadinessEnum>
export type AdminListNotarizedDocumentsInput = z.infer<typeof AdminListNotarizedDocumentsInputSchema>
export type AdminNotarizedDocumentRow = z.infer<typeof AdminNotarizedDocumentRowSchema>
export type AdminListNotarizedDocumentsResult = z.infer<
	typeof AdminListNotarizedDocumentsResultSchema
>
export type AdminBackfillNotarizedDocumentInput = z.infer<
	typeof AdminBackfillNotarizedDocumentInputSchema
>
export type AdminBackfillNotarizedDocumentResult = z.infer<
	typeof AdminBackfillNotarizedDocumentResultSchema
>
export type AdminBackfillNotarizedDocumentsBatchInput = z.infer<
	typeof AdminBackfillNotarizedDocumentsBatchInputSchema
>
export type AdminBackfillNotarizedDocumentsBatchResult = z.infer<
	typeof AdminBackfillNotarizedDocumentsBatchResultSchema
>

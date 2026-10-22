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
import {
	TicketAnalyticsRangeSchema,
	TicketCategoryBreakdownSchema,
	TicketCategorySchema,
	TicketPrioritySchema,
	TicketStatusBreakdownSchema,
	TicketStatusGroupSchema,
	TicketStatusSchema,
	type TicketAnalyticsInputSchema,
} from "../tickets/tickets.schema.js"

const AdminAssignableUserRoleEnum = z.enum([
	"enp",
	"client",
	"admin",
	"super_admin",
	"sub_org_admin",
])

export const AdminUserSchema = z.object({
	id: z.string(),
	email: z.string(),
	name: z.string(),
	/** E.164 mobile from ENP/client profile when set. */
	phone: z.string().nullable(),
	role: UserRoleEnum,
	complianceAuditAccess: z.boolean(),
	/** Stored email OTP MFA preference (`users.email_mfa_enabled`). */
	emailMfaEnabled: z.boolean().optional(),
	/** Super-admin flag: eKYC and liveness are treated as passed (`users.kyc_bypass`). */
	kycBypass: z.boolean().optional(),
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

export const AdminListUsersInputSchema = z.object({
	page: z.coerce.number().int().min(0).optional().default(0),
	limit: z.coerce.number().int().min(1).max(100).optional().default(10),
	search: z.string().trim().max(200).optional(),
	role: UserRoleEnum.optional(),
	accountTier: AccountTierEnum.optional(),
	createdAtPreset: AdminListUsersCreatedAtPresetEnum.optional().default("all"),
	certificateFilter: AdminListUsersCertificateFilterEnum.optional().default("all"),
	includeDeleted: z.coerce.boolean().optional().default(false),
	/** Filter ENPs by firm sub-organization. */
	subOrgId: z.string().min(1).optional(),
})

export const AdminUserSummarySchema = z.object({
	total: z.number().int().nonnegative(),
	active: z.number().int().nonnegative(),
	deactivated: z.number().int().nonnegative(),
	enps: z.number().int().nonnegative(),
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
})

export const AdminSyncIdentityAuditSchema = z.object({
	id: z.string().min(1),
})

export const AdminSyncIdentityAuditResultSchema = z.object({
	result: z.enum([
		"applied",
		"still_review",
		"not_found",
		"artifacts_synced",
		"artifacts_unavailable",
	]),
	status: z.string().optional(),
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

export const AdminAdobeSignSubOrgCredentialsInputSchema = z.object({
	subOrgId: z.string().trim().min(1),
})

export const AdminAdobeSignSubOrgCredentialsSchema = z.object({
	subOrgId: z.string(),
	oauthClientId: z.string().nullable(),
	oauthClientSecretMasked: z.string().nullable(),
	hasOauthClientSecret: z.boolean(),
	apiBaseUrl: z.string().nullable(),
	isConnected: z.boolean(),
})

export const AdminSaveAdobeSignSubOrgCredentialsInputSchema = z.object({
	subOrgId: z.string().trim().min(1),
	oauthClientId: z.string().trim().min(1),
	oauthClientSecret: z.string().trim().min(1),
	apiBaseUrl: z
		.string()
		.trim()
		.url()
		.regex(
			/^https:\/\/api\.[a-z0-9-]+\.(adobesign|echosign)\.com\/?$/i,
			"Must be an Adobe API base URL, e.g. https://api.na1.adobesign.com"
		),
})

export const AdminAdobeSignSubOrgSecretRevealSchema = z.object({
	subOrgId: z.string(),
	oauthClientId: z.string().nullable(),
	oauthClientSecret: z.string(),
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

export const AdminTicketSchema = z.object({
	id: z.number().int().positive(),
	ticketCode: z.string(),
	category: TicketCategorySchema,
	name: z.string(),
	email: z.string().email(),
	subject: z.string(),
	priority: TicketPrioritySchema,
	concern: z.string(),
	status: TicketStatusSchema,
	authorId: z.string().nullable(),
	firstViewedAt: z.string().nullable(),
	firstViewedByUserId: z.string().nullable(),
	isUnread: z.boolean(),
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const AdminListTicketsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(200).optional().default(25),
	offset: z.coerce.number().int().min(0).optional().default(0),
	status: TicketStatusSchema.optional(),
	statusGroup: TicketStatusGroupSchema.optional(),
	priority: TicketPrioritySchema.optional(),
	category: TicketCategorySchema.optional(),
	readStatus: z.enum(["all", "unread", "viewed"]).optional().default("all"),
	q: z.string().trim().max(255).optional(),
})

export const AdminListTicketsResultSchema = z.object({
	items: z.array(AdminTicketSchema),
	total: z.number().int().nonnegative(),
	statusCounts: z.object({
		received: z.number().int().nonnegative(),
		inProgress: z.number().int().nonnegative(),
		resolved: z.number().int().nonnegative(),
		closed: z.number().int().nonnegative(),
	}),
})

export const AdminTicketAnalyticsResultSchema = z.object({
	range: TicketAnalyticsRangeSchema,
	totals: z.object({
		submitted: z.number().int().nonnegative(),
		unread: z.number().int().nonnegative(),
		open: z.number().int().nonnegative(),
		inProgress: z.number().int().nonnegative(),
		resolved: z.number().int().nonnegative(),
		closed: z.number().int().nonnegative(),
	}),
	timing: z.object({
		/** Percent of submitted tickets with a linked superadmin response. */
		responseRate: z.number().min(0).max(100),
		/** Null when no linked support message exists in the selected cohort. */
		averageFirstResponseMinutes: z.number().nonnegative().nullable(),
		/** Null when no selected ticket has a resolved/closed status audit. */
		averageResolutionMinutes: z.number().nonnegative().nullable(),
	}),
	categoryBreakdown: z.array(TicketCategoryBreakdownSchema),
	statusBreakdown: z.array(TicketStatusBreakdownSchema),
	trend: z.array(
		z.object({
			date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
			submitted: z.number().int().nonnegative(),
			resolved: z.number().int().nonnegative(),
		})
	),
})

export const AdminTicketIdSchema = z.object({
	id: z.coerce.number().int().positive(),
})

export const AdminUpdateTicketStatusSchema = z.object({
	id: z.coerce.number().int().positive(),
	status: TicketStatusSchema,
})

export const AdminMarkTicketViewedSchema = AdminTicketIdSchema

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
export type AdminListTicketsInput = z.infer<typeof AdminListTicketsInputSchema>
export type AdminListTicketsResult = z.infer<typeof AdminListTicketsResultSchema>
export type AdminTicket = z.infer<typeof AdminTicketSchema>
export type AdminTicketAnalyticsInput = z.infer<typeof TicketAnalyticsInputSchema>
export type AdminTicketAnalyticsResult = z.infer<typeof AdminTicketAnalyticsResultSchema>
export type AdminAuditEvent = z.infer<typeof AdminAuditEventSchema>
export type AdminUpdateTicketStatusInput = z.infer<typeof AdminUpdateTicketStatusSchema>
export type AdminMarkTicketViewedInput = z.infer<typeof AdminMarkTicketViewedSchema>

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
	"voucher_redeem",
	"billeroo_sync",
	"postpaid_settlement",
	"signup_bonus_forfeit",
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
	"voucher_redeem",
	"billeroo_sync",
	"postpaid_settlement",
	"signup_bonus_forfeit",
])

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
export type AdminAdobeSignSubOrgCredentials = z.infer<
	typeof AdminAdobeSignSubOrgCredentialsSchema
>
export type AdminAdobeSignSubOrgSecretReveal = z.infer<
	typeof AdminAdobeSignSubOrgSecretRevealSchema
>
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
export const IntegrationApiKeyScopeEnum = z.enum(["enps:read", "notarization"])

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

import { oc } from "@orpc/contract"
import { z } from "zod"

import { BookingQuotePaymentStatusSchema } from "../appointments/appointments.schema.js"
import {
	AdminApproveEnpCommissionCertificateSchema,
	AdminEnpCommissionCertificateSchema,
	AdminEnpCommissionCertificatesPageSchema,
	AdminListEnpCommissionCertificatesInputSchema,
	AdminRejectEnpCommissionCertificateSchema,
	AdminRevokeEnpCommissionCertificateSchema,
	AdminVerifyNpnCommissionResultSchema,
	AdminVerifyNpnCommissionSchema,
} from "../enp-commission-certificates/enp-commission-certificates.schema.js"
import {
	GetIntegrationEnpInputSchema,
	IntegrationEnpProfileSchema,
	ListIntegrationEnpsInputSchema,
	ListIntegrationEnpsResultSchema,
} from "../external-api/external-api.schema.js"
import {
	AdminApproveLawyerVerificationSchema,
	AdminLawyerVerificationSchema,
	AdminListLawyerVerificationsInputSchema,
	AdminRejectLawyerVerificationSchema,
} from "../lawyer-verification/lawyer-verification.schema.js"
import { PaymentIntentSchema, PaymentRefundRequestSchema } from "../payments/payments.schema.js"
import { SubOrgIdSchema, SubOrgSchema } from "../sub-orgs/sub-orgs.schema.js"
import {
	AdminGetProfessionalInputSchema,
	AdminListProfessionalsInputSchema,
	AdminListProfessionalsResultSchema,
	AdminProfessionalDocumentAccessInputSchema,
	AdminProfessionalDocumentAccessResultSchema,
	ProfessionalDossierSchema,
} from "./admin-professionals.schema.js"
import {
	AdminManualIdentityInputSchema,
	AdminManualIdentitySummarySchema,
	AdminSaveManualIdentityInputSchema,
} from "./admin-manual-identity.schema.js"
import {
	AdminListSecretaryLogsInputSchema,
	AdminListSecretaryLogsResultSchema,
} from "./admin-secretary-logs.schema.js"
import {
	AdminApproveChatbotDocumentUploadSchema,
	AdminApproveChatbotOcrUploadSchema,
	AdminAuditEventSchema,
	AdminCancellationAnalyticsInputSchema,
	AdminCancellationAnalyticsSchema,
	AdminChatbotConversationIdSchema,
	AdminChatbotDocumentExtractSchema,
	AdminChatbotDocumentUploadIdSchema,
	AdminChatbotKnowledgeItemIdSchema,
	AdminChatbotOcrExtractSchema,
	AdminChatbotOcrUploadIdSchema,
	AdminCreateChatbotKnowledgeItemSchema,
	AdminCreateIntegrationApiKeyInputSchema,
	AdminCreateIntegrationApiKeyResultSchema,
	AdminCreateSecretaryInputSchema,
	AdminCreateSecretaryResultSchema,
	AdminDailyDocumentAppointmentAnalyticsInputSchema,
	AdminDailyDocumentAppointmentAnalyticsSchema,
	AdminTopEnpsByNotarizationsInputSchema,
	AdminTopEnpsByNotarizationsResultSchema,
	AdminDashboardStatsSchema,
	AdminDoconchainDeleteSubOrgMemberSchema,
	AdminDoconchainDeleteSubOrgSchema,
	AdminDoconchainMovedMemberSchema,
	AdminDoconchainMoveMemberSchema,
	AdminDoconchainParentOrgSchema,
	AdminDoconchainParentOrgSyncInputSchema,
	AdminDoconchainParentOrgSyncResultSchema,
	AdminDoconchainSubOrgCreateResultSchema,
	AdminDoconchainSubOrgCreateSchema,
	AdminDoconchainSubOrgCredentialsInputSchema,
	AdminDoconchainSubOrgCredentialsSchema,
	AdminDoconchainSubOrgInviteEnsureSchema,
	AdminDoconchainSubOrgInviteSchema,
	AdminDoconchainSubOrgMemberSchema,
	AdminDoconchainSubOrgMembersInputSchema,
	AdminDoconchainSubOrgSchema,
	AdminDoconchainSubOrgSecretInputSchema,
	AdminDoconchainSubOrgSecretRevealSchema,
	AdminDoconchainSubOrgTypeSchema,
	AdminDoconchainTransferCreditsResultSchema,
	AdminDoconchainTransferCreditsSchema,
	AdminEnpPartnerApplicationIdSchema,
	AdminEnpPartnerApplicationSchema,
	AdminFirmClientInviteSchema,
	AdminGetQreditUsageSummaryInputSchema,
	AdminGrantExamRetakeResultSchema,
	AdminGrantExamRetakeSchema,
	AdminGrantQreditsToEnpInputSchema,
	AdminGrantQreditsToEnpResultSchema,
	AdminBackfillNotarizedDocumentInputSchema,
	AdminBackfillNotarizedDocumentResultSchema,
	AdminBackfillNotarizedDocumentsBatchInputSchema,
	AdminBackfillNotarizedDocumentsBatchResultSchema,
	AdminIdentityAuditSchema,
	AdminListNotarizedDocumentsInputSchema,
	AdminListNotarizedDocumentsResultSchema,
	AdminIntegrationApiKeySchema,
	AdminListChatbotConversationsInputSchema,
	AdminListChatbotConversationsResultSchema,
	AdminListChatbotKnowledgeInputSchema,
	AdminListChatbotKnowledgeResultSchema,
	AdminListCtcRequestsInputSchema,
	AdminListCtcRequestsResultSchema,
	AdminListCtcReviewRequestsInputSchema,
	AdminListCtcReviewRequestsResultSchema,
	AdminListEnpPartnerApplicationsInputSchema,
	AdminListEnpPartnerApplicationsResultSchema,
	AdminListFirmClientInvitesSchema,
	AdminListFreeQreditsInputSchema,
	AdminListFreeQreditsResultSchema,
	AdminListFreeQreditUsageInputSchema,
	AdminListFreeQreditUsageResultSchema,
	AdminListIntegrationApiKeysResultSchema,
	AdminListPartnerOrdersInputSchema,
	AdminListPartnerOrdersResultSchema,
	AdminListQreditUsageInputSchema,
	AdminListQreditUsageResultSchema,
	AdminListRefundRequestsSchema,
	AdminListSalesLeadsInputSchema,
	AdminListSalesLeadsResultSchema,
	AdminListTokenTransactionsInputSchema,
	AdminListTokenTransactionsResultSchema,
	AdminListUsersInputSchema,
	AdminListUsersResultSchema,
	AdminMarkPaymentPaidSchema,
	AdminNotifyIdentityAuditResultSchema,
	AdminNotifyIdentityAuditSchema,
	AdminApproveIdentityAuditResultSchema,
	AdminApproveIdentityAuditSchema,
	AdminPartnerOrderIdSchema,
	AdminPartnerOrderSchema,
	AdminQreditUsageSummaryResultSchema,
	AdminRecordExternalQuotePaymentProofSchema,
	AdminRefundExecutionResultSchema,
	AdminRefundPaymentSchema,
	AdminRefundRequestIdSchema,
	AdminRegistryOversightEntrySchema,
	AdminRejectRefundRequestSchema,
	AdminResendSubOrgAdminInviteResultSchema,
	AdminResendSubOrgAdminInviteSchema,
	AdminRevealIntegrationApiKeyInputSchema,
	AdminRevealIntegrationApiKeyResultSchema,
	AdminRevokeIntegrationApiKeyInputSchema,
	AdminRotateIntegrationWebhookSecretInputSchema,
	AdminRotateIntegrationWebhookSecretResultSchema,
	AdminSalesLeadIdSchema,
	AdminSalesLeadSchema,
	AdminScSyncStatusSchema,
	AdminSecretarySchema,
	AdminSetChatbotKnowledgeItemFeaturedSchema,
	AdminSetComplianceAccessSchema,
	AdminSetEnpScCommissionStatusSchema,
	AdminSetUserAccountTierSchema,
	AdminSetUserEmailMfaSchema,
	AdminSubOrgCreateSchema,
	AdminSubOrgUpdateSchema,
	AdminSyncIdentityAuditResultSchema,
	AdminSyncIdentityAuditSchema,
	AdminSyncQlearnEnpProfilesResultSchema,
	AdminUpdateChatbotKnowledgeItemSchema,
	AdminUpdateEnpPartnerApplicationStatusSchema,
	AdminUpdateIntegrationApiKeyInputSchema,
	AdminUpdatePartnerOrderStatusSchema,
	AdminUpdateSalesLeadStatusSchema,
	AdminUpdateUserRoleSchema,
	AdminUserIdParamSchema,
	AdminUserSchema,
	ChatbotConversationDetailSchema,
	ChatbotDocumentUploadSchema,
	ChatbotKnowledgeItemSchema,
	ChatbotOcrUploadSchema,
} from "./admin.schema.js"

export const adminContract = {
	dashboard: oc
		.route({
			method: "GET",
			path: "/admin/dashboard",
			summary: "Get admin dashboard stats",
			tags: ["Admin"],
		})
		.output(AdminDashboardStatsSchema),

	listUsers: oc
		.route({
			method: "GET",
			path: "/admin/users",
			summary: "List users in paginated batches (admin)",
			tags: ["Admin"],
		})
		.input(AdminListUsersInputSchema)
		.output(AdminListUsersResultSchema),

	listSecretaries: oc
		.route({
			method: "GET",
			path: "/admin/secretaries",
			summary: "List secretary accounts (admin)",
			tags: ["Admin"],
		})
		.output(z.array(AdminSecretarySchema)),

	listSecretaryLogs: oc
		.route({
			method: "GET",
			path: "/admin/secretary-logs",
			summary:
				"Audited actions by the secretaries of the caller's own sub-organization, newest first (sub-org admin)",
			tags: ["Admin"],
		})
		.input(AdminListSecretaryLogsInputSchema)
		.output(AdminListSecretaryLogsResultSchema),

	createSecretary: oc
		.route({
			method: "POST",
			path: "/admin/secretaries",
			summary: "Invite a secretary by email; the account is created on sign-up (sub-org admin)",
			tags: ["Admin"],
		})
		.input(AdminCreateSecretaryInputSchema)
		.output(AdminCreateSecretaryResultSchema),

	deactivateSecretary: oc
		.route({
			method: "POST",
			path: "/admin/secretaries/deactivate",
			summary:
				"Deactivate a secretary, or revoke a pending secretary invite, in the current sub-organization (sub-org admin)",
			tags: ["Admin"],
		})
		.input(AdminUserIdParamSchema)
		.output(z.object({ ok: z.literal(true) })),

	listSalesLeads: oc
		.route({
			method: "GET",
			path: "/admin/sales-leads",
			summary: "List Talk to Sales submissions (super admin)",
			tags: ["Admin"],
		})
		.input(AdminListSalesLeadsInputSchema)
		.output(AdminListSalesLeadsResultSchema),

	getSalesLead: oc
		.route({
			method: "GET",
			path: "/admin/sales-leads/{id}",
			summary: "Get Talk to Sales submission detail (super admin)",
			tags: ["Admin"],
		})
		.input(AdminSalesLeadIdSchema)
		.output(AdminSalesLeadSchema),

	updateSalesLeadStatus: oc
		.route({
			method: "POST",
			path: "/admin/sales-leads/status",
			summary: "Update Talk to Sales submission status (super admin)",
			tags: ["Admin"],
		})
		.input(AdminUpdateSalesLeadStatusSchema)
		.output(AdminSalesLeadSchema),

	listPartnerOrders: oc
		.route({
			method: "GET",
			path: "/admin/partner-orders",
			summary: "List partner order form submissions (super admin)",
			tags: ["Admin"],
		})
		.input(AdminListPartnerOrdersInputSchema)
		.output(AdminListPartnerOrdersResultSchema),

	getPartnerOrder: oc
		.route({
			method: "GET",
			path: "/admin/partner-orders/{id}",
			summary: "Get partner order form submission detail (super admin)",
			tags: ["Admin"],
		})
		.input(AdminPartnerOrderIdSchema)
		.output(AdminPartnerOrderSchema),

	updatePartnerOrderStatus: oc
		.route({
			method: "POST",
			path: "/admin/partner-orders/status",
			summary: "Update partner order status (super admin)",
			tags: ["Admin"],
		})
		.input(AdminUpdatePartnerOrderStatusSchema)
		.output(AdminPartnerOrderSchema),

	listEnpPartnerApplications: oc
		.route({
			method: "GET",
			path: "/admin/enp-partner-applications",
			summary: "List ENP partner network applications (super admin)",
			tags: ["Admin"],
		})
		.input(AdminListEnpPartnerApplicationsInputSchema)
		.output(AdminListEnpPartnerApplicationsResultSchema),

	getEnpPartnerApplication: oc
		.route({
			method: "GET",
			path: "/admin/enp-partner-applications/{id}",
			summary: "Get ENP partner network application detail (super admin)",
			tags: ["Admin"],
		})
		.input(AdminEnpPartnerApplicationIdSchema)
		.output(AdminEnpPartnerApplicationSchema),

	updateEnpPartnerApplicationStatus: oc
		.route({
			method: "POST",
			path: "/admin/enp-partner-applications/status",
			summary: "Update ENP partner network application status (super admin)",
			tags: ["Admin"],
		})
		.input(AdminUpdateEnpPartnerApplicationStatusSchema)
		.output(AdminEnpPartnerApplicationSchema),

	updateUserRole: oc
		.route({
			method: "PUT",
			path: "/admin/users/role",
			summary:
				"Update user role. Only a super admin grants or removes admin, super_admin or Operations Admin; Operations Admin and admin may set Sub-org Admin or remove a sub-org admin role; nobody changes their own role; the last active super admin stays. A stale expectedCurrentRole is CONFLICT { currentRole }.",
			tags: ["Admin"],
		})
		.input(AdminUpdateUserRoleSchema)
		.output(AdminUserSchema),

	setComplianceAccess: oc
		.route({
			method: "POST",
			path: "/admin/users/compliance-access",
			summary: "Grant or revoke compliance audit access (audited)",
			tags: ["Admin"],
		})
		.input(AdminSetComplianceAccessSchema)
		.output(AdminUserSchema),

	setUserEmailMfa: oc
		.route({
			method: "POST",
			path: "/admin/users/email-mfa",
			summary: "Turn email MFA on/off for a specific user (super_admin)",
			tags: ["Admin"],
		})
		.input(AdminSetUserEmailMfaSchema)
		.output(AdminUserSchema),

	setUserKycBypass: oc
		.route({
			method: "POST",
			path: "/admin/users/kyc-bypass",
			summary: "Bypass eKYC and liveness for a specific user (super_admin)",
			tags: ["Admin"],
		})
		.input(AdminSetUserEmailMfaSchema)
		.output(AdminUserSchema),

	getUserManualIdentity: oc
		.route({
			method: "GET",
			path: "/admin/users/manual-identity",
			summary:
				"A user's manual government ID (if any) with short-lived signed image links, plus their latest HyperVerge attempt (super_admin)",
			tags: ["Admin"],
		})
		.input(AdminManualIdentityInputSchema)
		.output(AdminManualIdentitySummarySchema),

	saveUserManualIdentity: oc
		.route({
			method: "POST",
			path: "/admin/users/manual-identity",
			summary:
				"Record or replace a manual government ID HyperVerge does not support and mark the user identity-verified (super_admin, audited)",
			tags: ["Admin"],
		})
		.input(AdminSaveManualIdentityInputSchema)
		.output(AdminManualIdentitySummarySchema),

	setUserAccountTier: oc
		.route({
			method: "POST",
			path: "/admin/users/account-tier",
			summary:
				"Set a user's account tier (normal / enterprise). Does not control consultation access",
			tags: ["Admin"],
		})
		.input(AdminSetUserAccountTierSchema)
		.output(AdminUserSchema),

	promoteUserToEnp: oc
		.route({
			method: "POST",
			path: "/admin/users/promote-enp",
			summary: "Auto-pass a user to a certified ENP, skipping course/exam/KYC (super_admin)",
			tags: ["Admin"],
		})
		.input(AdminUserIdParamSchema)
		.output(z.object({ created: z.boolean() })),

	/** T-008 §3.5: professionals dossier (Super Admin, Operations Admin). */
	listProfessionals: oc
		.route({
			method: "GET",
			path: "/admin/professionals",
			summary: "List lawyers and ENPs with credential completeness (no credential numbers)",
			tags: ["Admin"],
		})
		.input(AdminListProfessionalsInputSchema)
		.output(AdminListProfessionalsResultSchema),

	getProfessional: oc
		.route({
			method: "GET",
			path: "/admin/professionals/{userId}",
			summary: "A professional's dossier (each view is audited before it is returned)",
			tags: ["Admin"],
		})
		.input(AdminGetProfessionalInputSchema)
		.output(ProfessionalDossierSchema),

	getProfessionalDocumentAccess: oc
		.route({
			method: "POST",
			path: "/admin/professionals/{userId}/documents/access",
			summary: "A 60-second signed link to one of a professional's documents (audited)",
			tags: ["Admin"],
		})
		.input(AdminProfessionalDocumentAccessInputSchema)
		.output(AdminProfessionalDocumentAccessResultSchema),

	listEnpCommissionCertificates: oc
		.route({
			method: "GET",
			path: "/admin/enp-commission-certificates",
			summary:
				"List all ENP commission certificate records, including ENPs who have not submitted one",
			tags: ["Admin"],
		})
		.input(AdminListEnpCommissionCertificatesInputSchema)
		.output(AdminEnpCommissionCertificatesPageSchema),

	approveEnpCommissionCertificate: oc
		.route({
			method: "POST",
			path: "/admin/enp-commission-certificates/approve",
			summary: "Approve an applicant's commission certificate (skips QLearn, grants ENP)",
			tags: ["Admin"],
		})
		.input(AdminApproveEnpCommissionCertificateSchema)
		.output(AdminEnpCommissionCertificateSchema),

	rejectEnpCommissionCertificate: oc
		.route({
			method: "POST",
			path: "/admin/enp-commission-certificates/reject",
			summary:
				"Reject an applicant's commission certificate with a reason. CONFLICT with { currentStatus, currentRevision } when expectedRevision is stale",
			tags: ["Admin"],
		})
		.input(AdminRejectEnpCommissionCertificateSchema)
		.output(AdminEnpCommissionCertificateSchema),

	revokeEnpCommissionCertificate: oc
		.route({
			method: "POST",
			path: "/admin/enp-commission-certificates/revoke",
			summary:
				"Revoke an approved commission certificate with a reason the ENP sees (super_admin). CONFLICT with { currentStatus, currentRevision } when it is no longer the approved revision",
			tags: ["Admin"],
		})
		.input(AdminRevokeEnpCommissionCertificateSchema)
		.output(AdminEnpCommissionCertificateSchema),

	verifyNpnCommission: oc
		.route({
			method: "POST",
			path: "/admin/enp-commission-certificates/verify-npn",
			summary:
				"Read-only Supreme Court commission status for an NPN + Roll pair; status and checked time only (super_admin)",
			tags: ["Admin"],
		})
		.input(AdminVerifyNpnCommissionSchema)
		.output(AdminVerifyNpnCommissionResultSchema),

	listLawyerVerifications: oc
		.route({
			method: "GET",
			path: "/admin/lawyer-verifications",
			summary: "List lawyer credential verifications submitted by applicants",
			tags: ["Admin"],
		})
		.input(AdminListLawyerVerificationsInputSchema)
		.output(z.array(AdminLawyerVerificationSchema)),

	approveLawyerVerification: oc
		.route({
			method: "POST",
			path: "/admin/lawyer-verifications/approve",
			summary: "Approve a lawyer's credential verification",
			tags: ["Admin"],
		})
		.input(AdminApproveLawyerVerificationSchema)
		.output(AdminLawyerVerificationSchema),

	rejectLawyerVerification: oc
		.route({
			method: "POST",
			path: "/admin/lawyer-verifications/reject",
			summary: "Reject a lawyer's credential verification with a reason",
			tags: ["Admin"],
		})
		.input(AdminRejectLawyerVerificationSchema)
		.output(AdminLawyerVerificationSchema),

	identityAudits: oc
		.route({
			method: "GET",
			path: "/admin/identity-audits",
			summary: "List identity verification records waiting on HyperVerge or already decided",
			tags: ["Admin"],
		})
		.output(z.array(AdminIdentityAuditSchema)),
	syncIdentityAudit: oc
		.route({
			method: "POST",
			path: "/admin/identity-audits/sync",
			summary:
				"Pull HyperVerge's reviewer decision for a needs-review KYC case and apply it (super_admin)",
			tags: ["Admin"],
		})
		.input(AdminSyncIdentityAuditSchema)
		.output(AdminSyncIdentityAuditResultSchema),
	notifyIdentityAudit: oc
		.route({
			method: "POST",
			path: "/admin/identity-audits/notify",
			summary: "Email the user about an incomplete identity verification and how to reach support",
			tags: ["Admin"],
		})
		.input(AdminNotifyIdentityAuditSchema)
		.output(AdminNotifyIdentityAuditResultSchema),
	approveIdentityAudit: oc
		.route({
			method: "POST",
			path: "/admin/identity-audits/approve",
			summary:
				"Approve a declined or manually declined KYC record with a reason; forwarded to Hyper Bot as a manual approval (super_admin)",
			tags: ["Admin"],
		})
		.input(AdminApproveIdentityAuditSchema)
		.output(AdminApproveIdentityAuditResultSchema),
	scSyncStatus: oc
		.route({
			method: "GET",
			path: "/admin/sc-sync",
			summary: "Get SC sync statuses",
			tags: ["Admin"],
		})
		.output(z.array(AdminScSyncStatusSchema)),

	grantExamRetake: oc
		.route({
			method: "POST",
			path: "/admin/exam-retake-grant",
			summary: "Grant a paid exam retake via admin override (audited)",
			tags: ["Admin"],
		})
		.input(AdminGrantExamRetakeSchema)
		.output(AdminGrantExamRetakeResultSchema),

	syncQlearnEnpProfiles: oc
		.route({
			method: "POST",
			path: "/admin/qlearn/sync-enp-profiles",
			summary: "Bulk-sync ENP profiles to QLearn (POST /integration/users/bulk-update)",
			tags: ["Admin"],
		})
		.output(AdminSyncQlearnEnpProfilesResultSchema),

	softDeleteUser: oc
		.route({
			method: "POST",
			path: "/admin/users/soft-delete",
			summary: "Soft-delete a user (sets deleted_at)",
			tags: ["Admin"],
		})
		.input(AdminUserIdParamSchema)
		.output(z.object({ ok: z.literal(true) })),

	restoreUser: oc
		.route({
			method: "POST",
			path: "/admin/users/restore",
			summary: "Restore a soft-deleted user (clears deleted_at)",
			tags: ["Admin"],
		})
		.input(AdminUserIdParamSchema)
		.output(z.object({ ok: z.literal(true) })),

	listUserAudits: oc
		.route({
			method: "GET",
			path: "/admin/users/{userId}/audits",
			summary: "Audit events related to a user",
			tags: ["Admin"],
		})
		.input(AdminUserIdParamSchema)
		.output(z.array(AdminAuditEventSchema)),

	revokeCertificate: oc
		.route({
			method: "POST",
			path: "/admin/users/revoke-certificate",
			summary: "Revoke ENP certificate (audited)",
			tags: ["Admin"],
		})
		.input(AdminUserIdParamSchema)
		.output(z.object({ ok: z.literal(true) })),

	reinstateCertificate: oc
		.route({
			method: "POST",
			path: "/admin/users/reinstate-certificate",
			summary: "Reinstate a previously revoked ENP certificate (audited)",
			tags: ["Admin"],
		})
		.input(AdminUserIdParamSchema)
		.output(z.object({ ok: z.literal(true) })),

	setEnpScCommissionStatus: oc
		.route({
			method: "POST",
			path: "/admin/users/sc-commission-status",
			summary: "Admin override of ENP Supreme Court commission status (audited)",
			tags: ["Admin"],
		})
		.input(AdminSetEnpScCommissionStatusSchema)
		.output(AdminUserSchema),

	syncEnpScCommissionFromSc: oc
		.route({
			method: "POST",
			path: "/admin/users/sc-commission-sync",
			summary: "Force refresh ENP commission status from Supreme Court (clears admin override)",
			tags: ["Admin"],
		})
		.input(AdminUserIdParamSchema)
		.output(AdminUserSchema),

	listPayments: oc
		.route({
			method: "GET",
			path: "/admin/payments",
			summary: "List all payment intents",
			tags: ["Admin"],
		})
		.output(z.array(PaymentIntentSchema)),

	listTokenTransactions: oc
		.route({
			method: "GET",
			path: "/admin/token-transactions",
			summary: "List token ledger transactions across users (super admin)",
			tags: ["Admin"],
		})
		.input(AdminListTokenTransactionsInputSchema)
		.output(AdminListTokenTransactionsResultSchema),

	getQreditUsageSummary: oc
		.route({
			method: "GET",
			path: "/admin/qredit-usage/summary",
			summary: "ENP Qredit usage totals with overall and per-ENP breakdown (accounting)",
			tags: ["Admin"],
		})
		.input(AdminGetQreditUsageSummaryInputSchema)
		.output(AdminQreditUsageSummaryResultSchema),

	listQreditUsage: oc
		.route({
			method: "GET",
			path: "/admin/qredit-usage",
			summary: "Itemized ENP Qredit charges for a period (accounting)",
			tags: ["Admin"],
		})
		.input(AdminListQreditUsageInputSchema)
		.output(AdminListQreditUsageResultSchema),

	listFreeQredits: oc
		.route({
			method: "GET",
			path: "/admin/free-qredits",
			summary: "List ENP wallets with free (bonus) Qredit balances (accounting)",
			tags: ["Admin"],
		})
		.input(AdminListFreeQreditsInputSchema)
		.output(AdminListFreeQreditsResultSchema),

	listFreeQreditUsage: oc
		.route({
			method: "GET",
			path: "/admin/free-qredits/usage",
			summary: "Free vs purchased Qredit spend for a period (accounting)",
			tags: ["Admin"],
		})
		.input(AdminListFreeQreditUsageInputSchema)
		.output(AdminListFreeQreditUsageResultSchema),

	markPaymentPaid: oc
		.route({
			method: "POST",
			path: "/admin/payments/mark-paid",
			summary: "Mark a pending payment as succeeded (admin override, audited)",
			tags: ["Admin"],
		})
		.input(AdminMarkPaymentPaidSchema)
		.output(PaymentIntentSchema),

	recordExternalQuotePaymentProof: oc
		.route({
			method: "POST",
			path: "/admin/payments/external-quote-proof-received",
			summary: "Record external quote payment proof received outside the platform (superadmin)",
			tags: ["Admin"],
		})
		.input(AdminRecordExternalQuotePaymentProofSchema)
		.output(BookingQuotePaymentStatusSchema),

	listRefundRequests: oc
		.route({
			method: "GET",
			path: "/admin/payments/refund-requests",
			summary: "List payment refund requests awaiting admin approval",
			tags: ["Admin"],
		})
		.input(AdminListRefundRequestsSchema)
		.output(z.array(PaymentRefundRequestSchema)),

	approveRefundRequest: oc
		.route({
			method: "POST",
			path: "/admin/payments/refund-requests/approve",
			summary: "Approve a pending refund request and execute TLPE reversal/refund",
			tags: ["Admin"],
		})
		.input(AdminRefundRequestIdSchema)
		.output(AdminRefundExecutionResultSchema),

	rejectRefundRequest: oc
		.route({
			method: "POST",
			path: "/admin/payments/refund-requests/reject",
			summary: "Reject a pending refund request",
			tags: ["Admin"],
		})
		.input(AdminRejectRefundRequestSchema)
		.output(PaymentRefundRequestSchema),

	refundPayment: oc
		.route({
			method: "POST",
			path: "/admin/payments/refund",
			summary: "Direct TLPE refund/reversal for a succeeded payment (admin, audited)",
			tags: ["Admin"],
		})
		.input(AdminRefundPaymentSchema)
		.output(AdminRefundExecutionResultSchema),

	listSubOrgs: oc
		.route({
			method: "GET",
			path: "/admin/sub-orgs",
			summary: "List all sub-organizations (admin)",
			tags: ["Admin"],
		})
		.output(z.array(SubOrgSchema)),

	doconchainParentOrg: oc
		.route({
			method: "GET",
			path: "/admin/sub-orgs/parent-org",
			summary: "Get DocOnChain parent organization and credit balance (admin)",
			tags: ["Admin"],
		})
		.output(AdminDoconchainParentOrgSchema),

	listDoconchainSubOrgs: oc
		.route({
			method: "GET",
			path: "/admin/sub-orgs/doconchain",
			summary: "List DocOnChain sub-organizations under the parent org (admin)",
			tags: ["Admin"],
		})
		.output(z.array(AdminDoconchainSubOrgSchema)),

	listDoconchainSubOrgTypes: oc
		.route({
			method: "GET",
			path: "/admin/sub-orgs/doconchain/types",
			summary: "List DocOnChain sub-organization types (admin)",
			tags: ["Admin"],
		})
		.output(z.array(AdminDoconchainSubOrgTypeSchema)),

	createDoconchainSubOrg: oc
		.route({
			method: "POST",
			path: "/admin/sub-orgs/doconchain",
			summary: "Create a DocOnChain sub-organization under the parent org (admin)",
			tags: ["Admin"],
		})
		.input(AdminDoconchainSubOrgCreateSchema)
		.output(AdminDoconchainSubOrgCreateResultSchema),

	getDoconchainSubOrgCredentials: oc
		.route({
			method: "GET",
			path: "/admin/sub-orgs/doconchain/{subOrganizationUuid}/credentials",
			summary: "Get masked stored DocOnChain client credentials for a sub-organization (admin)",
			tags: ["Admin"],
		})
		.input(AdminDoconchainSubOrgCredentialsInputSchema)
		.output(AdminDoconchainSubOrgCredentialsSchema),

	revealDoconchainSubOrgSecret: oc
		.route({
			method: "POST",
			path: "/admin/sub-orgs/doconchain/reveal-secret",
			summary: "Super admin credential reveal (audited)",
			tags: ["Admin"],
		})
		.input(AdminDoconchainSubOrgSecretInputSchema)
		.output(AdminDoconchainSubOrgSecretRevealSchema),

	transferDoconchainCreditsToSubOrg: oc
		.route({
			method: "POST",
			path: "/admin/sub-orgs/doconchain/transfer-credits",
			summary: "Transfer DocOnChain parent-org credits to a sub-organization (admin)",
			tags: ["Admin"],
		})
		.input(AdminDoconchainTransferCreditsSchema)
		.output(AdminDoconchainTransferCreditsResultSchema),

	ensureDoconchainSubOrgInvite: oc
		.route({
			method: "POST",
			path: "/admin/sub-orgs/doconchain/invite",
			summary: "Get or create a reusable invite QR token for a DocOnChain sub-organization (admin)",
			tags: ["Admin"],
		})
		.input(AdminDoconchainSubOrgInviteEnsureSchema)
		.output(AdminDoconchainSubOrgInviteSchema),

	resendSubOrgAdminInvite: oc
		.route({
			method: "POST",
			path: "/admin/sub-orgs/doconchain/admin-invite/resend",
			summary: "Resend the set-password invite email for a sub-org admin",
			tags: ["Admin"],
		})
		.input(AdminResendSubOrgAdminInviteSchema)
		.output(AdminResendSubOrgAdminInviteResultSchema),

	moveDoconchainOrgMember: oc
		.route({
			method: "POST",
			path: "/admin/sub-orgs/doconchain/members/move",
			summary: "Move a DocOnChain member to a sub-org by email (admin)",
			tags: ["Admin"],
		})
		.input(AdminDoconchainMoveMemberSchema)
		.output(AdminDoconchainMovedMemberSchema),

	listDoconchainSubOrgMembers: oc
		.route({
			method: "GET",
			path: "/admin/sub-orgs/doconchain/{subOrganizationUuid}/members",
			summary: "List members of a DocOnChain sub-organization (admin)",
			tags: ["Admin"],
		})
		.input(AdminDoconchainSubOrgMembersInputSchema)
		.output(z.array(AdminDoconchainSubOrgMemberSchema)),

	deleteDoconchainSubOrgMember: oc
		.route({
			method: "POST",
			path: "/admin/sub-orgs/doconchain/members/delete",
			summary:
				"Delete a DocOnChain sub-org member by moving them back to the parent organization (admin)",
			tags: ["Admin"],
		})
		.input(AdminDoconchainDeleteSubOrgMemberSchema)
		.output(z.object({ ok: z.literal(true) })),

	deleteDoconchainSubOrg: oc
		.route({
			method: "DELETE",
			path: "/admin/sub-orgs/doconchain/{subOrganizationUuid}",
			summary: "Delete a DocOnChain sub-organization (admin; only when it has no members/admins)",
			tags: ["Admin"],
		})
		.input(AdminDoconchainDeleteSubOrgSchema)
		.output(z.object({ ok: z.literal(true), message: z.string().nullable() })),

	syncDoconchainParentOrgMembers: oc
		.route({
			method: "POST",
			path: "/admin/doconchain/parent-org/sync-members",
			summary:
				"Auto-join QLegal users into the configured DocOnChain parent org (super admin; prelive backfill)",
			tags: ["Admin"],
		})
		.input(AdminDoconchainParentOrgSyncInputSchema)
		.output(AdminDoconchainParentOrgSyncResultSchema),

	createSubOrg: oc
		.route({
			method: "POST",
			path: "/admin/sub-orgs",
			summary: "Create a sub-organization for any owner (admin)",
			tags: ["Admin"],
		})
		.input(AdminSubOrgCreateSchema)
		.output(SubOrgSchema),

	updateSubOrg: oc
		.route({
			method: "PUT",
			path: "/admin/sub-orgs",
			summary: "Update a sub-organization (admin)",
			tags: ["Admin"],
		})
		.input(AdminSubOrgUpdateSchema)
		.output(SubOrgSchema),

	listFirmClientInvites: oc
		.route({
			method: "GET",
			path: "/admin/firm-clients/invites",
			summary: "List firm client invites for a sub-organization",
			tags: ["Admin"],
		})
		.input(AdminListFirmClientInvitesSchema)
		.output(z.array(AdminFirmClientInviteSchema)),

	softDeleteSubOrg: oc
		.route({
			method: "POST",
			path: "/admin/sub-orgs/soft-delete",
			summary: "Soft-delete a sub-organization (admin)",
			tags: ["Admin"],
		})
		.input(SubOrgIdSchema)
		.output(z.object({ ok: z.literal(true) })),

	registryOversight: oc
		.route({
			method: "GET",
			path: "/admin/registry-oversight",
			summary: "Registry act counts per ENP (read-only)",
			tags: ["Admin"],
		})
		.output(z.array(AdminRegistryOversightEntrySchema)),

	listCtcRequests: oc
		.route({
			method: "GET",
			path: "/admin/ctc-requests",
			summary: "List all certified true copy requests between clients and ENPs",
			tags: ["Admin"],
		})
		.input(AdminListCtcRequestsInputSchema)
		.output(AdminListCtcRequestsResultSchema),

	listCtcReviewRequests: oc
		.route({
			method: "GET",
			path: "/admin/ctc-review-requests",
			summary:
				"Read-only oversight of Certified True Copy requests (RON-124). Only the originating ENP acts on them.",
			tags: ["Admin"],
		})
		.input(AdminListCtcReviewRequestsInputSchema)
		.output(AdminListCtcReviewRequestsResultSchema),

	cancellationAnalytics: oc
		.route({
			method: "GET",
			path: "/admin/analytics/cancellations",
			summary: "Cancellation reason analytics by client vs ENP",
			tags: ["Admin"],
		})
		.input(AdminCancellationAnalyticsInputSchema)
		.output(AdminCancellationAnalyticsSchema),

	dailyDocumentAppointmentAnalytics: oc
		.route({
			method: "GET",
			path: "/admin/analytics/daily-documents-appointments",
			summary: "Daily counts for available/new/notarized documents and cancelled/declined requests",
			tags: ["Admin"],
		})
		.input(AdminDailyDocumentAppointmentAnalyticsInputSchema)
		.output(AdminDailyDocumentAppointmentAnalyticsSchema),

	topEnpsByNotarizations: oc
		.route({
			method: "GET",
			path: "/admin/analytics/top-enps-by-notarizations",
			summary: "Top 10 ENPs by completed notarizations for daily, weekly, monthly, or yearly Manila windows",
			tags: ["Admin"],
		})
		.input(AdminTopEnpsByNotarizationsInputSchema)
		.output(AdminTopEnpsByNotarizationsResultSchema),

	listChatbotKnowledge: oc
		.route({
			method: "GET",
			path: "/admin/chatbot/knowledge",
			summary: "List chatbot knowledge base items",
			tags: ["Admin"],
		})
		.input(AdminListChatbotKnowledgeInputSchema)
		.output(AdminListChatbotKnowledgeResultSchema),

	createChatbotKnowledgeItem: oc
		.route({
			method: "POST",
			path: "/admin/chatbot/knowledge",
			summary: "Create a chatbot knowledge base item",
			tags: ["Admin"],
		})
		.input(AdminCreateChatbotKnowledgeItemSchema)
		.output(ChatbotKnowledgeItemSchema),

	updateChatbotKnowledgeItem: oc
		.route({
			method: "PUT",
			path: "/admin/chatbot/knowledge",
			summary: "Update a chatbot knowledge base item",
			tags: ["Admin"],
		})
		.input(AdminUpdateChatbotKnowledgeItemSchema)
		.output(ChatbotKnowledgeItemSchema),

	deleteChatbotKnowledgeItem: oc
		.route({
			method: "POST",
			path: "/admin/chatbot/knowledge/delete",
			summary: "Delete a chatbot knowledge base item",
			tags: ["Admin"],
		})
		.input(AdminChatbotKnowledgeItemIdSchema)
		.output(z.object({ ok: z.literal(true) })),

	setChatbotKnowledgeItemFeatured: oc
		.route({
			method: "POST",
			path: "/admin/chatbot/knowledge/featured",
			summary: "Feature/unfeature a quick-answer item as a chatbot widget greeting chip",
			tags: ["Admin"],
		})
		.input(AdminSetChatbotKnowledgeItemFeaturedSchema)
		.output(ChatbotKnowledgeItemSchema),

	listChatbotConversations: oc
		.route({
			method: "GET",
			path: "/admin/chatbot/conversations",
			summary: "List chatbot conversations",
			tags: ["Admin"],
		})
		.input(AdminListChatbotConversationsInputSchema)
		.output(AdminListChatbotConversationsResultSchema),

	getChatbotConversation: oc
		.route({
			method: "GET",
			path: "/admin/chatbot/conversations/{id}",
			summary: "Get a chatbot conversation transcript",
			tags: ["Admin"],
		})
		.input(AdminChatbotConversationIdSchema)
		.output(ChatbotConversationDetailSchema),

	extractChatbotOcrText: oc
		.route({
			method: "POST",
			path: "/admin/chatbot/ocr/extract",
			summary: "Run OCR on an uploaded image and queue it for review",
			tags: ["Admin"],
		})
		.input(AdminChatbotOcrExtractSchema)
		.output(ChatbotOcrUploadSchema),

	listPendingChatbotOcrUploads: oc
		.route({
			method: "GET",
			path: "/admin/chatbot/ocr/pending",
			summary: "List OCR uploads awaiting review",
			tags: ["Admin"],
		})
		.output(z.array(ChatbotOcrUploadSchema)),

	approveChatbotOcrUpload: oc
		.route({
			method: "POST",
			path: "/admin/chatbot/ocr/approve",
			summary: "Approve an OCR upload into the knowledge base",
			tags: ["Admin"],
		})
		.input(AdminApproveChatbotOcrUploadSchema)
		.output(ChatbotKnowledgeItemSchema),

	discardChatbotOcrUpload: oc
		.route({
			method: "POST",
			path: "/admin/chatbot/ocr/discard",
			summary: "Discard an OCR upload",
			tags: ["Admin"],
		})
		.input(AdminChatbotOcrUploadIdSchema)
		.output(z.object({ ok: z.literal(true) })),

	extractChatbotDocumentText: oc
		.route({
			method: "POST",
			path: "/admin/chatbot/documents/extract",
			summary:
				"Extract text from an uploaded DOCX/Markdown/plain-text file and queue it for review",
			tags: ["Admin"],
		})
		.input(AdminChatbotDocumentExtractSchema)
		.output(ChatbotDocumentUploadSchema),

	listPendingChatbotDocumentUploads: oc
		.route({
			method: "GET",
			path: "/admin/chatbot/documents/pending",
			summary: "List document uploads awaiting review",
			tags: ["Admin"],
		})
		.output(z.array(ChatbotDocumentUploadSchema)),

	approveChatbotDocumentUpload: oc
		.route({
			method: "POST",
			path: "/admin/chatbot/documents/approve",
			summary: "Approve a document upload into the knowledge base",
			tags: ["Admin"],
		})
		.input(AdminApproveChatbotDocumentUploadSchema)
		.output(ChatbotKnowledgeItemSchema),

	discardChatbotDocumentUpload: oc
		.route({
			method: "POST",
			path: "/admin/chatbot/documents/discard",
			summary: "Discard a document upload",
			tags: ["Admin"],
		})
		.input(AdminChatbotDocumentUploadIdSchema)
		.output(z.object({ ok: z.literal(true) })),

	listIntegrationApiKeys: oc
		.route({
			method: "GET",
			path: "/admin/integration-api-keys",
			summary: "List integration API keys (metadata only)",
			tags: ["Admin"],
		})
		.output(AdminListIntegrationApiKeysResultSchema),

	createIntegrationApiKey: oc
		.route({
			method: "POST",
			path: "/admin/integration-api-keys",
			summary: "Create an integration API key (plaintext returned once)",
			tags: ["Admin"],
		})
		.input(AdminCreateIntegrationApiKeyInputSchema)
		.output(AdminCreateIntegrationApiKeyResultSchema),

	revokeIntegrationApiKey: oc
		.route({
			method: "POST",
			path: "/admin/integration-api-keys/{id}/revoke",
			summary: "Revoke an integration API key",
			tags: ["Admin"],
		})
		.input(AdminRevokeIntegrationApiKeyInputSchema)
		.output(AdminIntegrationApiKeySchema),

	revealIntegrationApiKey: oc
		.route({
			method: "POST",
			path: "/admin/integration-api-keys/{id}/reveal",
			summary: "Reveal the plaintext integration API key (audited)",
			tags: ["Admin"],
		})
		.input(AdminRevealIntegrationApiKeyInputSchema)
		.output(AdminRevealIntegrationApiKeyResultSchema),

	updateIntegrationApiKey: oc
		.route({
			method: "PUT",
			path: "/admin/integration-api-keys/{id}",
			summary: "Update integration key name, scopes, redirect URIs, or webhook URL",
			tags: ["Admin"],
		})
		.input(AdminUpdateIntegrationApiKeyInputSchema)
		.output(AdminIntegrationApiKeySchema),

	rotateIntegrationWebhookSecret: oc
		.route({
			method: "POST",
			path: "/admin/integration-api-keys/{id}/webhook-secret",
			summary: "Generate a new webhook signing secret (plaintext returned once, audited)",
			tags: ["Admin"],
		})
		.input(AdminRotateIntegrationWebhookSecretInputSchema)
		.output(AdminRotateIntegrationWebhookSecretResultSchema),

	listIntegrationEnps: oc
		.route({
			method: "GET",
			path: "/admin/integration-enps",
			summary: "Preview ENP list (same payload as external API; admin session)",
			tags: ["Admin"],
		})
		.input(ListIntegrationEnpsInputSchema)
		.output(ListIntegrationEnpsResultSchema),

	getIntegrationEnp: oc
		.route({
			method: "GET",
			path: "/admin/integration-enps/{id}",
			summary: "Preview a single ENP (same payload as external API; admin session)",
			tags: ["Admin"],
		})
		.input(GetIntegrationEnpInputSchema)
		.output(IntegrationEnpProfileSchema),

	grantQreditsToEnp: oc
		.route({
			method: "POST",
			path: "/admin/grant-qredits",
			summary: "Super admin balance adjustment (audited)",
			tags: ["Admin"],
		})
		.input(AdminGrantQreditsToEnpInputSchema)
		.output(AdminGrantQreditsToEnpResultSchema),

	listNotarizedDocumentBackfills: oc
		.route({
			method: "GET",
			path: "/admin/notarized-document-backfill",
			summary:
				"List DocOnChain notarized projects and local verify backfill readiness (super_admin)",
			tags: ["Admin"],
		})
		.input(AdminListNotarizedDocumentsInputSchema)
		.output(AdminListNotarizedDocumentsResultSchema),

	backfillNotarizedDocument: oc
		.route({
			method: "POST",
			path: "/admin/notarized-document-backfill/backfill",
			summary:
				"Archive sealed PDF and/or fetch DocOnChain vault document code for one project (super_admin)",
			tags: ["Admin"],
		})
		.input(AdminBackfillNotarizedDocumentInputSchema)
		.output(AdminBackfillNotarizedDocumentResultSchema),

	backfillNotarizedDocumentsBatch: oc
		.route({
			method: "POST",
			path: "/admin/notarized-document-backfill/backfill-batch",
			summary: "Backfill the next incomplete notarized documents (super_admin)",
			tags: ["Admin"],
		})
		.input(AdminBackfillNotarizedDocumentsBatchInputSchema)
		.output(AdminBackfillNotarizedDocumentsBatchResultSchema),
}

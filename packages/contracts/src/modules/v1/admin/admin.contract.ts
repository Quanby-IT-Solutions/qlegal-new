import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	FirmCreditTopUpRequestSchema,
	FirmCreditsEnsureSchema,
	FirmCreditsListLedgerInputSchema,
	FirmCreditsListLedgerResultSchema,
	FirmCreditsListTopUpRequestsInputSchema,
	FirmCreditsListTopUpRequestsResultSchema,
	FirmCreditsQuoteTopUpRequestSchema,
	FirmCreditsRejectTopUpRequestSchema,
	FirmCreditsSubOrgParamSchema,
	FirmCreditsTopUpRequestIdSchema,
	FirmCreditsTopUpSchema,
	FirmWalletSchema,
} from "../firm-credits/firm-credits.schema.js"
import { PaymentIntentSchema, PaymentRefundRequestSchema } from "../payments/payments.schema.js"
import { SubOrgSchema } from "../sub-orgs/sub-orgs.schema.js"
import {
	AdminAddDoconchainMemberResultSchema,
	AdminAddDoconchainMemberSchema,
	AdminAssignableEnpSchema,
	AdminAuditEventSchema,
	AdminCancellationAnalyticsInputSchema,
	AdminCancellationAnalyticsSchema,
	AdminCreateSecretaryResultSchema,
	AdminCreateSecretarySchema,
	AdminDashboardStatsSchema,
	AdminFirmDashboardSchema,
	AdminFirmEnpSchema,
	AdminGrantExamRetakeResultSchema,
	AdminGrantExamRetakeSchema,
	AdminIdentityAuditSchema,
	AdminListDoconchainSubOrgMembersResultSchema,
	AdminListDoconchainSubOrgMembersSchema,
	AdminListRefundRequestsSchema,
	AdminMarkPaymentPaidSchema,
	AdminMoveDoconchainMemberToParentResultSchema,
	AdminMoveDoconchainMemberToParentSchema,
	AdminRefundExecutionResultSchema,
	AdminRefundPaymentSchema,
	AdminRefundRequestIdSchema,
	AdminRegistryOversightEntrySchema,
	AdminRejectRefundRequestSchema,
	AdminReviewIdentitySchema,
	AdminScSyncStatusSchema,
	AdminSecretaryAssignmentInputSchema,
	AdminSecretaryIdSchema,
	AdminSecretarySchema,
	AdminSetComplianceAccessSchema,
	AdminSetEnpScCommissionStatusSchema,
	AdminSoftDeleteSubOrgResultSchema,
	AdminSoftDeleteSubOrgSchema,
	AdminSubOrgCreateSchema,
	AdminSubOrgUpdateSchema,
	AdminTransferDoconchainCreditsResultSchema,
	AdminTransferDoconchainCreditsSchema,
	AdminUpdateUserRoleSchema,
	AdminUserIdParamSchema,
	AdminUserSchema,
	DoconchainOrgCreditsSchema,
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
			summary: "List all users (admin)",
			tags: ["Admin"],
		})
		.output(z.array(AdminUserSchema)),

	listSecretaries: oc
		.route({
			method: "GET",
			path: "/admin/secretaries",
			summary: "List secretary accounts and ENP assignments",
			tags: ["Admin"],
		})
		.output(z.array(AdminSecretarySchema)),

	createSecretary: oc
		.route({
			method: "POST",
			path: "/admin/secretaries",
			summary: "Create a secretary account with a one-time temporary password",
			tags: ["Admin"],
		})
		.input(AdminCreateSecretarySchema)
		.output(AdminCreateSecretaryResultSchema),

	deactivateSecretary: oc
		.route({
			method: "POST",
			path: "/admin/secretaries/deactivate",
			summary: "Deactivate a secretary account",
			tags: ["Admin"],
		})
		.input(AdminSecretaryIdSchema)
		.output(AdminSecretarySchema),

	listSecretaryAssignableEnps: oc
		.route({
			method: "GET",
			path: "/admin/secretaries/enps",
			summary: "List ENPs assignable to secretaries",
			tags: ["Admin"],
		})
		.output(z.array(AdminAssignableEnpSchema)),

	getFirmDashboard: oc
		.route({
			method: "GET",
			path: "/admin/firm-dashboard",
			summary: "Firm-scoped dashboard for Gorriceta admin",
			tags: ["Admin"],
		})
		.output(AdminFirmDashboardSchema),

	listFirmEnps: oc
		.route({
			method: "GET",
			path: "/admin/firm-enps",
			summary: "List ENPs linked to the enterprise firm",
			tags: ["Admin"],
		})
		.output(z.array(AdminFirmEnpSchema)),

	assignSecretaryEnp: oc
		.route({
			method: "POST",
			path: "/admin/secretaries/assign",
			summary: "Assign an ENP to a secretary",
			tags: ["Admin"],
		})
		.input(AdminSecretaryAssignmentInputSchema)
		.output(AdminSecretarySchema),

	unassignSecretaryEnp: oc
		.route({
			method: "POST",
			path: "/admin/secretaries/unassign",
			summary: "Unassign an ENP from a secretary",
			tags: ["Admin"],
		})
		.input(AdminSecretaryAssignmentInputSchema)
		.output(AdminSecretarySchema),

	updateUserRole: oc
		.route({
			method: "PUT",
			path: "/admin/users/role",
			summary: "Update user role",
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

	identityAudits: oc
		.route({
			method: "GET",
			path: "/admin/identity-audits",
			summary: "List identity verification audits",
			tags: ["Admin"],
		})
		.output(z.array(AdminIdentityAuditSchema)),

	reviewIdentity: oc
		.route({
			method: "POST",
			path: "/admin/identity-audits/review",
			summary: "Review identity verification",
			tags: ["Admin"],
		})
		.input(AdminReviewIdentitySchema)
		.output(AdminIdentityAuditSchema),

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

	softDeleteUser: oc
		.route({
			method: "POST",
			path: "/admin/users/soft-delete",
			summary: "Soft-delete a user (sets deleted_at)",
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

	markPaymentPaid: oc
		.route({
			method: "POST",
			path: "/admin/payments/mark-paid",
			summary: "Mark a pending payment as succeeded (admin override, audited)",
			tags: ["Admin"],
		})
		.input(AdminMarkPaymentPaidSchema)
		.output(PaymentIntentSchema),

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

	softDeleteSubOrg: oc
		.route({
			method: "POST",
			path: "/admin/sub-orgs/{subOrgId}/soft-delete",
			summary: "Soft-delete a sub-organization (admin)",
			tags: ["Admin"],
		})
		.input(AdminSoftDeleteSubOrgSchema)
		.output(AdminSoftDeleteSubOrgResultSchema),

	registryOversight: oc
		.route({
			method: "GET",
			path: "/admin/registry-oversight",
			summary: "Registry act counts per ENP (read-only)",
			tags: ["Admin"],
		})
		.output(z.array(AdminRegistryOversightEntrySchema)),

	cancellationAnalytics: oc
		.route({
			method: "GET",
			path: "/admin/analytics/cancellations",
			summary: "Cancellation reason analytics by client vs ENP",
			tags: ["Admin"],
		})
		.input(AdminCancellationAnalyticsInputSchema)
		.output(AdminCancellationAnalyticsSchema),

	getFirmCredits: oc
		.route({
			method: "GET",
			path: "/admin/firm-credits/{subOrgId}",
			summary: "Get enterprise firm credit wallet balance",
			tags: ["Admin", "FirmCredits"],
		})
		.input(FirmCreditsSubOrgParamSchema)
		.output(FirmWalletSchema.nullable()),

	ensureFirmCredits: oc
		.route({
			method: "POST",
			path: "/admin/firm-credits/ensure",
			summary: "Create a firm credit wallet for a sub-org if missing",
			tags: ["Admin", "FirmCredits"],
		})
		.input(FirmCreditsEnsureSchema)
		.output(FirmWalletSchema),

	topUpFirmCredits: oc
		.route({
			method: "POST",
			path: "/admin/firm-credits/top-up",
			summary: "Top up enterprise firm platform credits",
			tags: ["Admin", "FirmCredits"],
		})
		.input(FirmCreditsTopUpSchema)
		.output(FirmWalletSchema),

	listFirmCreditsLedger: oc
		.route({
			method: "GET",
			path: "/admin/firm-credits/{subOrgId}/ledger",
			summary: "List firm credit ledger entries",
			tags: ["Admin", "FirmCredits"],
		})
		.input(FirmCreditsListLedgerInputSchema)
		.output(FirmCreditsListLedgerResultSchema),

	listFirmCreditTopUpRequests: oc
		.route({
			method: "GET",
			path: "/admin/firm-credit-top-up-requests",
			summary: "List firm credit top-up requests for Quanby ops",
			tags: ["Admin", "FirmCredits"],
		})
		.input(FirmCreditsListTopUpRequestsInputSchema)
		.output(FirmCreditsListTopUpRequestsResultSchema),

	quoteFirmCreditTopUpRequest: oc
		.route({
			method: "POST",
			path: "/admin/firm-credit-top-up-requests/{requestId}/quote",
			summary: "Set PHP price for a firm credit top-up request",
			tags: ["Admin", "FirmCredits"],
		})
		.input(FirmCreditsQuoteTopUpRequestSchema)
		.output(FirmCreditTopUpRequestSchema),

	confirmFirmCreditTopUpPayment: oc
		.route({
			method: "POST",
			path: "/admin/firm-credit-top-up-requests/{requestId}/confirm-payment",
			summary: "Confirm offline payment and apply firm credits",
			tags: ["Admin", "FirmCredits"],
		})
		.input(FirmCreditsTopUpRequestIdSchema)
		.output(FirmCreditTopUpRequestSchema),

	rejectFirmCreditTopUpRequest: oc
		.route({
			method: "POST",
			path: "/admin/firm-credit-top-up-requests/{requestId}/reject",
			summary: "Reject a firm credit top-up request",
			tags: ["Admin", "FirmCredits"],
		})
		.input(FirmCreditsRejectTopUpRequestSchema)
		.output(FirmCreditTopUpRequestSchema),

	getDoconchainOrgCredits: oc
		.route({
			method: "GET",
			path: "/admin/doconchain/org-credits",
			summary: "Get DocOnChain parent organization credit balance",
			tags: ["Admin", "DocOnChain"],
		})
		.output(DoconchainOrgCreditsSchema),

	transferDoconchainCredits: oc
		.route({
			method: "POST",
			path: "/admin/doconchain/transfer-credits",
			summary: "Transfer DocOnChain credits from parent org to a linked firm sub-org",
			tags: ["Admin", "DocOnChain"],
		})
		.input(AdminTransferDoconchainCreditsSchema)
		.output(AdminTransferDoconchainCreditsResultSchema),

	addDoconchainMember: oc
		.route({
			method: "POST",
			path: "/admin/doconchain/add-member",
			summary: "Invite a member to a linked DocOnChain sub-organization",
			tags: ["Admin", "DocOnChain"],
		})
		.input(AdminAddDoconchainMemberSchema)
		.output(AdminAddDoconchainMemberResultSchema),

	listDoconchainSubOrgMembers: oc
		.route({
			method: "GET",
			path: "/admin/doconchain/sub-org-members",
			summary: "List members of a linked DocOnChain sub-organization",
			tags: ["Admin", "DocOnChain"],
		})
		.input(AdminListDoconchainSubOrgMembersSchema)
		.output(AdminListDoconchainSubOrgMembersResultSchema),

	moveDoconchainMemberToParent: oc
		.route({
			method: "POST",
			path: "/admin/doconchain/move-member-to-parent",
			summary: "Move a DocOnChain sub-org member back to the parent organization",
			tags: ["Admin", "DocOnChain"],
		})
		.input(AdminMoveDoconchainMemberToParentSchema)
		.output(AdminMoveDoconchainMemberToParentResultSchema),
}

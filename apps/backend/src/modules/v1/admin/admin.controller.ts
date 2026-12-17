import { Controller, Req, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { ExternalApiService } from "../external-api/external-api.service"
import { overallQreditUsage, pageAdminQreditUsageEnps } from "../external-api/lib/qredit-usage"
import { FirmClientInviteService } from "../firm-client-invite/firm-client-invite.service"
import { applyCommonScenario, getMockScenario } from "../mock-data/mock-scenario.util"
import { HypervergeManualReviewSyncService } from "../onboarding/hyperverge-manual-review-sync.service"
import { AdminNotarizedDocumentBackfillService } from "./admin-notarized-document-backfill.service"
import { AdminService } from "./admin.service"
import { listAdminQreditUsageEnps } from "./lib/list-admin-qredit-usage-enps"
import { NpnCommissionVerificationService } from "./lib/npn-commission-verification.service"
import { resolveQreditUsagePeriod } from "./lib/qredit-usage-period"

const TENANT_ADMIN_ROLES = ["admin", "super_admin", "sub_org_admin"] as const
const ACCOUNTING_OPERATOR_ROLES = ["super_admin", "accounting"] as const
const SALES_OPERATOR_ROLES = ["super_admin", "sales"] as const

@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("admin", "super_admin")
export class AdminController {
	constructor(
		private readonly service: AdminService,
		private readonly firmClients: FirmClientInviteService,
		private readonly externalApi: ExternalApiService,
		private readonly hypervergeReviewSync: HypervergeManualReviewSyncService,
		private readonly npnVerification: NpnCommissionVerificationService,
		private readonly notarizedBackfill: AdminNotarizedDocumentBackfillService
	) {}

	@Roles(...TENANT_ADMIN_ROLES)
	@Implement(v1.admin.dashboard)
	async dashboard(@Req() req: Request) {
		return implement(v1.admin.dashboard).handler(async () => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Admin Dashboard")
			return this.service.getDashboardStats(req.qlegalSessionContext)
		})
	}

	@Roles("admin", "super_admin", "maxwell")
	@Implement(v1.admin.listUsers)
	async listUsers(@Req() req: Request) {
		return implement(v1.admin.listUsers).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") {
				return {
					items: [],
					total: 0,
					page: input.page,
					limit: input.limit,
					summary: {
						total: 0,
						active: 0,
						deactivated: 0,
						enps: 0,
						clients: 0,
						qlearnCertificates: 0,
						issuedToday: 0,
						certificateIssuanceDaily: [],
					},
				}
			}
			applyCommonScenario(scenario, "Admin Users")
			return this.service.listUsers(input, req.qlegalSessionContext)
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.admin.listSecretaries)
	async listSecretaries(@Req() req: Request) {
		return implement(v1.admin.listSecretaries).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Secretary management")
			return runOrpcHandler(() => this.service.listSecretaries(req.qlegalSessionContext))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.admin.listSecretaryLogs)
	async listSecretaryLogs(@Req() req: Request) {
		return implement(v1.admin.listSecretaryLogs).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.listSecretaryLogs(input, req.qlegalSessionContext))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.admin.createSecretary)
	async createSecretary(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.admin.createSecretary).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() =>
				this.service.createSecretary(input, actorId, req.qlegalSessionContext)
			)
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.admin.deactivateSecretary)
	async deactivateSecretary(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.admin.deactivateSecretary).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() =>
				this.service.deactivateSecretary(input.userId, actorId, req.qlegalSessionContext)
			)
		})
	}

	@Roles("super_admin", "sales")
	@Implement(v1.admin.listSalesLeads)
	async listSalesLeads() {
		return implement(v1.admin.listSalesLeads).handler(async ({ input }) => {
			return this.service.listSalesLeads(input)
		})
	}

	@Roles("super_admin", "sales")
	@Implement(v1.admin.getSalesLead)
	async getSalesLead() {
		return implement(v1.admin.getSalesLead).handler(async ({ input }) => {
			return this.service.getSalesLead(input.id)
		})
	}

	@Roles("super_admin", "sales")
	@Implement(v1.admin.updateSalesLeadStatus)
	async updateSalesLeadStatus(@Session() session: UserSession) {
		return implement(v1.admin.updateSalesLeadStatus).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.updateSalesLeadStatus(input.id, input.status, actorId)
		})
	}

	@Roles(...SALES_OPERATOR_ROLES)
	@Implement(v1.admin.listPartnerOrders)
	async listPartnerOrders() {
		return implement(v1.admin.listPartnerOrders).handler(async ({ input }) => {
			return this.service.listPartnerOrders(input)
		})
	}

	@Roles(...SALES_OPERATOR_ROLES)
	@Implement(v1.admin.getPartnerOrder)
	async getPartnerOrder() {
		return implement(v1.admin.getPartnerOrder).handler(async ({ input }) => {
			return this.service.getPartnerOrder(input.id)
		})
	}

	@Roles(...SALES_OPERATOR_ROLES)
	@Implement(v1.admin.updatePartnerOrderStatus)
	async updatePartnerOrderStatus(@Session() session: UserSession) {
		return implement(v1.admin.updatePartnerOrderStatus).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.updatePartnerOrderStatus(input.id, input.status, actorId)
		})
	}

	@Roles(...SALES_OPERATOR_ROLES)
	@Implement(v1.admin.listEnpPartnerApplications)
	async listEnpPartnerApplications() {
		return implement(v1.admin.listEnpPartnerApplications).handler(async ({ input }) => {
			return this.service.listEnpPartnerApplications(input)
		})
	}

	@Roles(...SALES_OPERATOR_ROLES)
	@Implement(v1.admin.getEnpPartnerApplication)
	async getEnpPartnerApplication() {
		return implement(v1.admin.getEnpPartnerApplication).handler(async ({ input }) => {
			return this.service.getEnpPartnerApplication(input.id)
		})
	}

	@Roles(...SALES_OPERATOR_ROLES)
	@Implement(v1.admin.updateEnpPartnerApplicationStatus)
	async updateEnpPartnerApplicationStatus(@Session() session: UserSession) {
		return implement(v1.admin.updateEnpPartnerApplicationStatus).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.updateEnpPartnerApplicationStatus(input.id, input.status, actorId)
		})
	}

	@Roles("admin", "super_admin", "maxwell")
	@Implement(v1.admin.updateUserRole)
	async updateUserRole(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.updateUserRole).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "User Role")
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.updateUserRole(
				input.userId,
				input.role,
				actorId,
				input.expectedCurrentRole
			)
		})
	}

	@Implement(v1.admin.setComplianceAccess)
	async setComplianceAccess(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.setComplianceAccess).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Compliance Access")
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setComplianceAccess(input.userId, input.granted, actorId)
		})
	}

	@Roles("super_admin")
	@Implement(v1.admin.setUserEmailMfa)
	async setUserEmailMfa(@Session() session: UserSession) {
		return implement(v1.admin.setUserEmailMfa).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setUserEmailMfa(input.userId, input.enabled, actorId)
		})
	}

	@Roles("super_admin")
	@Implement(v1.admin.setUserKycBypass)
	async setUserKycBypass(@Session() session: UserSession) {
		return implement(v1.admin.setUserKycBypass).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setUserKycBypass(input.userId, input.enabled, actorId)
		})
	}

	@Implement(v1.admin.setUserAccountTier)
	async setUserAccountTier(@Session() session: UserSession) {
		return implement(v1.admin.setUserAccountTier).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setUserAccountTier(input.userId, input.accountTier, actorId)
		})
	}

	@Roles("super_admin")
	@Implement(v1.admin.promoteUserToEnp)
	async promoteUserToEnp(@Session() session: UserSession) {
		return implement(v1.admin.promoteUserToEnp).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.promoteUserToEnp(input.userId, actorId)
		})
	}

	@Roles("admin", "super_admin", "maxwell")
	@Implement(v1.admin.listEnpCommissionCertificates)
	listEnpCommissionCertificates() {
		return implement(v1.admin.listEnpCommissionCertificates).handler(async ({ input }) =>
			this.service.listEnpCommissionCertificates(input)
		)
	}

	/**
	 * Admin and super_admin, as before. Re-approving a revoked certificate's replacement needs
	 * super_admin; the service checks that against the role from the authenticated session.
	 */
	@Roles("admin", "super_admin", "maxwell")
	@Implement(v1.admin.approveEnpCommissionCertificate)
	approveEnpCommissionCertificate(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.approveEnpCommissionCertificate).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.approveEnpCommissionCertificate(input.userId, actorId, {
				actorRole: req.qlegalSessionContext?.role ?? null,
				expectedRevision: input.expectedRevision,
			})
		})
	}

	@Roles("admin", "super_admin", "maxwell")
	@Implement(v1.admin.rejectEnpCommissionCertificate)
	rejectEnpCommissionCertificate(@Session() session: UserSession) {
		return implement(v1.admin.rejectEnpCommissionCertificate).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.rejectEnpCommissionCertificate(input.userId, input.reason, actorId, {
				expectedRevision: input.expectedRevision,
			})
		})
	}

	@Roles("super_admin", "maxwell")
	@Implement(v1.admin.revokeEnpCommissionCertificate)
	async revokeEnpCommissionCertificate(@Session() session: UserSession) {
		return implement(v1.admin.revokeEnpCommissionCertificate).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.revokeEnpCommissionCertificate(input, actorId)
		})
	}

	@Roles("super_admin", "maxwell")
	@Implement(v1.admin.verifyNpnCommission)
	async verifyNpnCommission(@Session() session: UserSession) {
		return implement(v1.admin.verifyNpnCommission).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.npnVerification.verify(input, actorId)
		})
	}

	@Implement(v1.admin.listLawyerVerifications)
	listLawyerVerifications() {
		return implement(v1.admin.listLawyerVerifications).handler(async ({ input }) =>
			this.service.listLawyerVerifications(input.status)
		)
	}

	@Implement(v1.admin.approveLawyerVerification)
	approveLawyerVerification(@Session() session: UserSession) {
		return implement(v1.admin.approveLawyerVerification).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.approveLawyerVerification(input.userId, actorId)
		})
	}

	@Implement(v1.admin.rejectLawyerVerification)
	rejectLawyerVerification(@Session() session: UserSession) {
		return implement(v1.admin.rejectLawyerVerification).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.rejectLawyerVerification(input.userId, input.reason, actorId)
		})
	}

	@Implement(v1.admin.identityAudits)
	async identityAudits(@Req() req: Request) {
		return implement(v1.admin.identityAudits).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Identity Audits")
			return this.service.listIdentityAudits()
		})
	}

	@Roles("super_admin")
	@Implement(v1.admin.syncIdentityAudit)
	async syncIdentityAudit(@Session() session: UserSession) {
		return implement(v1.admin.syncIdentityAudit).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.hypervergeReviewSync.syncFromHyperverge(input.id, actorId, {
				manualDeclineReason: input.manualDeclineReason,
			})
		})
	}

	@Roles("admin", "super_admin")
	@Implement(v1.admin.notifyIdentityAudit)
	async notifyIdentityAudit(@Session() session: UserSession) {
		return implement(v1.admin.notifyIdentityAudit).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.notifyIdentityAudit(input.id, actorId)
		})
	}

	@Roles("super_admin")
	@Implement(v1.admin.approveIdentityAudit)
	async approveIdentityAudit(@Session() session: UserSession) {
		return implement(v1.admin.approveIdentityAudit).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.hypervergeReviewSync.approveDeclinedByAdmin(input.id, actorId, input.reason)
		})
	}

	@Implement(v1.admin.scSyncStatus)
	async scSyncStatus(@Req() req: Request) {
		return implement(v1.admin.scSyncStatus).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "SC Sync Status")
			return this.service.getScSyncStatuses()
		})
	}

	@Implement(v1.admin.grantExamRetake)
	async grantExamRetake(@Session() session: UserSession) {
		return implement(v1.admin.grantExamRetake).handler(async ({ input }) => {
			const adminId = session.user?.id
			if (!adminId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.grantExamRetake(input.userId, adminId)
		})
	}

	@Roles("super_admin")
	@Implement(v1.admin.syncQlearnEnpProfiles)
	async syncQlearnEnpProfiles(@Session() session: UserSession) {
		return implement(v1.admin.syncQlearnEnpProfiles).handler(async () => {
			const adminId = session.user?.id
			if (!adminId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.syncQlearnEnpProfiles(adminId)
		})
	}

	@Implement(v1.admin.softDeleteUser)
	async softDeleteUser(@Session() session: UserSession) {
		return implement(v1.admin.softDeleteUser).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			if (input.userId === actorId) {
				throw new ORPCError("BAD_REQUEST", { message: "Cannot soft-delete your own account" })
			}
			return this.service.softDeleteUser(input.userId, actorId)
		})
	}

	@Implement(v1.admin.restoreUser)
	async restoreUser(@Session() session: UserSession) {
		return implement(v1.admin.restoreUser).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.restoreUser(input.userId, actorId)
		})
	}

	@Roles("admin", "super_admin", "maxwell")
	@Implement(v1.admin.listUserAudits)
	async listUserAudits() {
		return implement(v1.admin.listUserAudits).handler(async ({ input }) => {
			return this.service.listUserAudits(input.userId)
		})
	}

	@Implement(v1.admin.revokeCertificate)
	async revokeCertificate(@Session() session: UserSession) {
		return implement(v1.admin.revokeCertificate).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.revokeCertificate(input.userId, actorId)
		})
	}

	@Implement(v1.admin.reinstateCertificate)
	async reinstateCertificate(@Session() session: UserSession) {
		return implement(v1.admin.reinstateCertificate).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.reinstateCertificate(input.userId, actorId)
		})
	}

	@Implement(v1.admin.setEnpScCommissionStatus)
	async setEnpScCommissionStatus(@Session() session: UserSession) {
		return implement(v1.admin.setEnpScCommissionStatus).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setEnpScCommissionStatus(input.userId, input.status, actorId)
		})
	}

	@Implement(v1.admin.syncEnpScCommissionFromSc)
	async syncEnpScCommissionFromSc(@Session() session: UserSession) {
		return implement(v1.admin.syncEnpScCommissionFromSc).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.syncEnpScCommissionFromSc(input.userId, actorId)
		})
	}

	@Roles(...TENANT_ADMIN_ROLES, "accounting")
	@Implement(v1.admin.listPayments)
	async listPayments(@Req() req: Request) {
		return implement(v1.admin.listPayments).handler(async () => {
			return this.service.listPayments(req.qlegalSessionContext)
		})
	}

	@Roles(...ACCOUNTING_OPERATOR_ROLES)
	@Implement(v1.admin.listTokenTransactions)
	async listTokenTransactions() {
		return implement(v1.admin.listTokenTransactions).handler(async ({ input }) => {
			return this.service.listTokenTransactions(input)
		})
	}

	@Roles(...ACCOUNTING_OPERATOR_ROLES)
	@Implement(v1.admin.listFreeQredits)
	async listFreeQredits() {
		return implement(v1.admin.listFreeQredits).handler(async ({ input }) => {
			return this.service.listFreeQredits(input)
		})
	}

	@Roles(...ACCOUNTING_OPERATOR_ROLES)
	@Implement(v1.admin.listFreeQreditUsage)
	async listFreeQreditUsage() {
		return implement(v1.admin.listFreeQreditUsage).handler(async ({ input }) => {
			return this.service.listFreeQreditUsage(input)
		})
	}

	@Roles(...ACCOUNTING_OPERATOR_ROLES)
	@Implement(v1.admin.getQreditUsageSummary)
	async getQreditUsageSummary() {
		return implement(v1.admin.getQreditUsageSummary).handler(async ({ input }) => {
			return runOrpcHandler(async () => {
				const period = resolveQreditUsagePeriod({
					period: input.period,
					from: input.from,
					to: input.to,
				})
				const [result, allEnps] = await Promise.all([
					this.externalApi.getQreditUsageSummary({
						from: period.from,
						to: period.to,
						enpId: input.enpId,
						subOrgId: input.subOrgId,
						service: input.service,
						includeUnfinished: input.includeUnfinished,
						q: input.q,
					}),
					listAdminQreditUsageEnps({
						enpId: input.enpId,
						subOrgId: input.subOrgId,
						q: input.q,
					}),
				])
				const usageByEnpId = new Map(result.items.map(item => [item.enp.id, item]))
				const paged = pageAdminQreditUsageEnps(allEnps, usageByEnpId, input.page, input.limit)
				return {
					period: { preset: input.period, from: period.from, to: period.to },
					phpPerQredit: result.phpPerQredit,
					overall: overallQreditUsage(result.items),
					page: input.page,
					limit: input.limit,
					itemsTotal: paged.itemsTotal,
					items: paged.items,
				}
			})
		})
	}

	@Roles(...ACCOUNTING_OPERATOR_ROLES)
	@Implement(v1.admin.listQreditUsage)
	async listQreditUsage() {
		return implement(v1.admin.listQreditUsage).handler(async ({ input }) => {
			return runOrpcHandler(async () => {
				const period = resolveQreditUsagePeriod({
					period: input.period,
					from: input.from,
					to: input.to,
				})
				const result = await this.externalApi.listQreditUsage({
					from: period.from,
					to: period.to,
					enpId: input.enpId,
					subOrgId: input.subOrgId,
					service: input.service,
					includeUnfinished: input.includeUnfinished,
					q: input.q,
					page: input.page,
					limit: input.limit,
				})
				return {
					period: { preset: input.period, from: period.from, to: period.to },
					phpPerQredit: result.phpPerQredit,
					items: result.items,
					total: result.total,
					page: result.page,
					limit: result.limit,
				}
			})
		})
	}

	@Roles(...TENANT_ADMIN_ROLES, "accounting")
	@Implement(v1.admin.markPaymentPaid)
	async markPaymentPaid(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.markPaymentPaid).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() =>
				this.service.markPaymentPaid(input.paymentIntentId, actorId, req.qlegalSessionContext)
			)
		})
	}

	@Roles("super_admin")
	@Implement(v1.admin.recordExternalQuotePaymentProof)
	async recordExternalQuotePaymentProof(@Session() session: UserSession) {
		return implement(v1.admin.recordExternalQuotePaymentProof).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.recordExternalQuotePaymentProof(input, actorId)
		})
	}

	@Roles(...TENANT_ADMIN_ROLES, "accounting")
	@Implement(v1.admin.listRefundRequests)
	async listRefundRequests(@Req() req: Request) {
		return implement(v1.admin.listRefundRequests).handler(async ({ input }) => {
			return runOrpcHandler(() =>
				this.service.listRefundRequests(input.status, req.qlegalSessionContext)
			)
		})
	}

	@Roles(...TENANT_ADMIN_ROLES, "accounting")
	@Implement(v1.admin.approveRefundRequest)
	async approveRefundRequest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.approveRefundRequest).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() =>
				this.service.approveRefundRequest(input.requestId, actorId, req.qlegalSessionContext)
			)
		})
	}

	@Roles(...TENANT_ADMIN_ROLES, "accounting")
	@Implement(v1.admin.rejectRefundRequest)
	async rejectRefundRequest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.rejectRefundRequest).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() =>
				this.service.rejectRefundRequest(
					input.requestId,
					input.reason,
					actorId,
					req.qlegalSessionContext
				)
			)
		})
	}

	@Roles(...TENANT_ADMIN_ROLES, "accounting")
	@Implement(v1.admin.refundPayment)
	async refundPayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.refundPayment).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() =>
				this.service.refundPayment(
					input.paymentIntentId,
					input.reason,
					actorId,
					req.qlegalSessionContext
				)
			)
		})
	}

	@Roles(...TENANT_ADMIN_ROLES)
	@Implement(v1.admin.listSubOrgs)
	async listSubOrgs(@Req() req: Request) {
		return implement(v1.admin.listSubOrgs).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Sub-Organizations")
			return this.service.listSubOrgs(req.qlegalSessionContext)
		})
	}

	@Implement(v1.admin.doconchainParentOrg)
	async doconchainParentOrg(@Req() req: Request) {
		return implement(v1.admin.doconchainParentOrg).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") {
				return { organization: null, credits: null, error: null }
			}
			applyCommonScenario(scenario, "DocOnChain parent organization")
			return this.service.getDoconchainParentOrg()
		})
	}

	@Roles(...TENANT_ADMIN_ROLES)
	@Implement(v1.admin.listDoconchainSubOrgs)
	async listDoconchainSubOrgs(@Req() req: Request) {
		return implement(v1.admin.listDoconchainSubOrgs).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "DocOnChain sub-organizations")
			return this.service.listDoconchainSubOrgs(req.qlegalSessionContext)
		})
	}

	@Implement(v1.admin.listDoconchainSubOrgTypes)
	async listDoconchainSubOrgTypes(@Req() req: Request) {
		return implement(v1.admin.listDoconchainSubOrgTypes).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "DocOnChain sub-organization types")
			return this.service.listDoconchainSubOrgTypes()
		})
	}

	@Implement(v1.admin.createDoconchainSubOrg)
	async createDoconchainSubOrg(@Session() session: UserSession) {
		return implement(v1.admin.createDoconchainSubOrg).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.createDoconchainSubOrg(input, actorId))
		})
	}

	@Roles("super_admin")
	@Implement(v1.admin.syncDoconchainParentOrgMembers)
	async syncDoconchainParentOrgMembers(@Session() session: UserSession) {
		return implement(v1.admin.syncDoconchainParentOrgMembers).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.syncDoconchainParentOrgMembers(input, actorId))
		})
	}

	@Roles(...TENANT_ADMIN_ROLES)
	@Implement(v1.admin.getDoconchainSubOrgCredentials)
	async getDoconchainSubOrgCredentials(@Req() req: Request) {
		return implement(v1.admin.getDoconchainSubOrgCredentials).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "DocOnChain sub-organization credentials")
			return runOrpcHandler(() =>
				this.service.getDoconchainSubOrgCredentials(
					input.subOrganizationUuid,
					req.qlegalSessionContext
				)
			)
		})
	}

	@Roles("super_admin")
	@Implement(v1.admin.revealDoconchainSubOrgSecret)
	async revealDoconchainSubOrgSecret(@Session() session: UserSession) {
		return implement(v1.admin.revealDoconchainSubOrgSecret).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.revealDoconchainSubOrgSecret(input, actorId))
		})
	}

	@Implement(v1.admin.transferDoconchainCreditsToSubOrg)
	async transferDoconchainCreditsToSubOrg(@Session() session: UserSession) {
		return implement(v1.admin.transferDoconchainCreditsToSubOrg).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			try {
				return await this.service.transferDoconchainCreditsToSubOrg(input, actorId)
			} catch (e) {
				const message = e instanceof Error ? e.message : "Failed to transfer DocOnChain credits"
				throw new ORPCError("BAD_REQUEST", { message })
			}
		})
	}

	@Roles(...TENANT_ADMIN_ROLES)
	@Implement(v1.admin.ensureDoconchainSubOrgInvite)
	async ensureDoconchainSubOrgInvite(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.admin.ensureDoconchainSubOrgInvite).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() =>
				this.service.ensureDoconchainSubOrgInvite(input, actorId, req.qlegalSessionContext)
			)
		})
	}

	@Roles(...TENANT_ADMIN_ROLES)
	@Implement(v1.admin.resendSubOrgAdminInvite)
	async resendSubOrgAdminInvite(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.admin.resendSubOrgAdminInvite).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() =>
				this.service.resendSubOrgAdminInvite(
					input.subOrganizationUuid,
					actorId,
					req.qlegalSessionContext
				)
			)
		})
	}

	@Roles(...TENANT_ADMIN_ROLES)
	@Implement(v1.admin.moveDoconchainOrgMember)
	async moveDoconchainOrgMember(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.admin.moveDoconchainOrgMember).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() =>
				this.service.moveDoconchainOrgMember(input, actorId, req.qlegalSessionContext)
			)
		})
	}

	@Roles(...TENANT_ADMIN_ROLES)
	@Implement(v1.admin.listDoconchainSubOrgMembers)
	async listDoconchainSubOrgMembers(@Req() req: Request) {
		return implement(v1.admin.listDoconchainSubOrgMembers).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "DocOnChain sub-organization members")
			return runOrpcHandler(() =>
				this.service.listDoconchainSubOrgMembers(
					input.subOrganizationUuid,
					req.qlegalSessionContext
				)
			)
		})
	}

	@Roles(...TENANT_ADMIN_ROLES)
	@Implement(v1.admin.deleteDoconchainSubOrgMember)
	async deleteDoconchainSubOrgMember(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.admin.deleteDoconchainSubOrgMember).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() =>
				this.service.deleteDoconchainSubOrgMember(input, actorId, req.qlegalSessionContext)
			)
		})
	}

	@Implement(v1.admin.deleteDoconchainSubOrg)
	async deleteDoconchainSubOrg(@Session() session: UserSession) {
		return implement(v1.admin.deleteDoconchainSubOrg).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			try {
				return await this.service.deleteDoconchainSubOrg(input.subOrganizationUuid, actorId)
			} catch (e) {
				const message =
					e instanceof Error ? e.message : "Failed to delete DocOnChain sub-organization"
				throw new ORPCError("BAD_REQUEST", { message })
			}
		})
	}

	@Implement(v1.admin.createSubOrg)
	async createSubOrg(@Session() session: UserSession) {
		return implement(v1.admin.createSubOrg).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.createSubOrg(input, actorId)
		})
	}

	@Roles(...TENANT_ADMIN_ROLES)
	@Implement(v1.admin.updateSubOrg)
	async updateSubOrg(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.updateSubOrg).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			// QA-1: a Nest HttpException (403 out-of-scope) must map to its status, not 500.
			return runOrpcHandler(() =>
				this.service.updateSubOrg(input, actorId, req.qlegalSessionContext)
			)
		})
	}

	@Roles(...TENANT_ADMIN_ROLES)
	@Implement(v1.admin.listFirmClientInvites)
	async listFirmClientInvites(@Req() req: Request) {
		return implement(v1.admin.listFirmClientInvites).handler(async ({ input }) => {
			return runOrpcHandler(() => this.firmClients.list(input.subOrgId, req.qlegalSessionContext))
		})
	}

	@Implement(v1.admin.softDeleteSubOrg)
	async softDeleteSubOrg(@Session() session: UserSession) {
		return implement(v1.admin.softDeleteSubOrg).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.softDeleteSubOrg(input.id, actorId)
		})
	}

	@Implement(v1.admin.registryOversight)
	async registryOversight(@Req() req: Request) {
		return implement(v1.admin.registryOversight).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Registry oversight")
			return this.service.registryOversight()
		})
	}

	@Implement(v1.admin.listCtcRequests)
	async listCtcRequests(@Req() req: Request) {
		return implement(v1.admin.listCtcRequests).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") {
				return { items: [], total: 0, limit: input.limit, offset: input.offset }
			}
			applyCommonScenario(scenario, "CTC requests")
			return this.service.listCtcRequests(input)
		})
	}

	@Implement(v1.admin.listCtcReviewRequests)
	async listCtcReviewRequests(@Req() req: Request) {
		return implement(v1.admin.listCtcReviewRequests).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") {
				return { items: [], total: 0, limit: input.limit, offset: input.offset }
			}
			applyCommonScenario(scenario, "CTC requests")
			return this.service.listCtcReviewRequests(input)
		})
	}

	@Implement(v1.admin.cancellationAnalytics)
	async cancellationAnalytics(@Req() req: Request) {
		return implement(v1.admin.cancellationAnalytics).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") {
				return {
					totals: { all: 0, client: 0, enp: 0 },
					reasonBreakdown: [],
					trend: [],
					recent: [],
				}
			}
			applyCommonScenario(scenario, "Cancellation analytics")
			return this.service.cancellationAnalytics(input)
		})
	}

	@Implement(v1.admin.dailyDocumentAppointmentAnalytics)
	async dailyDocumentAppointmentAnalytics(@Req() req: Request) {
		return implement(v1.admin.dailyDocumentAppointmentAnalytics).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") {
				return {
					currentlyAvailable: 0,
					totals: {
						availableDocuments: 0,
						newDocuments: 0,
						notarizedDocuments: 0,
						cancelledAppointments: 0,
						declinedRequests: 0,
					},
					trend: [],
				}
			}
			applyCommonScenario(scenario, "Daily document appointment analytics")
			return this.service.dailyDocumentAppointmentAnalytics(input)
		})
	}

	@Roles("super_admin")
	@Implement(v1.admin.topEnpsByNotarizations)
	async topEnpsByNotarizations(@Req() req: Request) {
		return implement(v1.admin.topEnpsByNotarizations).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") {
				return {
					period: input.period,
					from: "",
					to: "",
					priorFrom: "",
					priorTo: "",
					items: [],
				}
			}
			applyCommonScenario(scenario, "Top ENPs by notarizations")
			return this.service.topEnpsByNotarizations(input)
		})
	}

	@Implement(v1.admin.listChatbotKnowledge)
	async listChatbotKnowledge() {
		return implement(v1.admin.listChatbotKnowledge).handler(async ({ input }) => {
			return this.service.listChatbotKnowledgeItems(input)
		})
	}

	@Implement(v1.admin.createChatbotKnowledgeItem)
	async createChatbotKnowledgeItem(@Session() session: UserSession) {
		return implement(v1.admin.createChatbotKnowledgeItem).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.createChatbotKnowledgeItem(input, actorId)
		})
	}

	@Implement(v1.admin.updateChatbotKnowledgeItem)
	async updateChatbotKnowledgeItem(@Session() session: UserSession) {
		return implement(v1.admin.updateChatbotKnowledgeItem).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.updateChatbotKnowledgeItem(input, actorId))
		})
	}

	@Implement(v1.admin.deleteChatbotKnowledgeItem)
	async deleteChatbotKnowledgeItem(@Session() session: UserSession) {
		return implement(v1.admin.deleteChatbotKnowledgeItem).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			await runOrpcHandler(() => this.service.deleteChatbotKnowledgeItem(input.id, actorId))
			return { ok: true as const }
		})
	}

	@Implement(v1.admin.setChatbotKnowledgeItemFeatured)
	async setChatbotKnowledgeItemFeatured(@Session() session: UserSession) {
		return implement(v1.admin.setChatbotKnowledgeItemFeatured).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.setChatbotKnowledgeItemFeatured(input, actorId))
		})
	}

	@Implement(v1.admin.listChatbotConversations)
	async listChatbotConversations() {
		return implement(v1.admin.listChatbotConversations).handler(async ({ input }) => {
			return this.service.listChatbotConversations(input)
		})
	}

	@Implement(v1.admin.getChatbotConversation)
	async getChatbotConversation() {
		return implement(v1.admin.getChatbotConversation).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.getChatbotConversation(input.id))
		})
	}

	@Implement(v1.admin.extractChatbotOcrText)
	async extractChatbotOcrText() {
		return implement(v1.admin.extractChatbotOcrText).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.extractChatbotOcrText(input))
		})
	}

	@Implement(v1.admin.listPendingChatbotOcrUploads)
	async listPendingChatbotOcrUploads() {
		return implement(v1.admin.listPendingChatbotOcrUploads).handler(async () => {
			return this.service.listPendingChatbotOcrUploads()
		})
	}

	@Implement(v1.admin.approveChatbotOcrUpload)
	async approveChatbotOcrUpload(@Session() session: UserSession) {
		return implement(v1.admin.approveChatbotOcrUpload).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.approveChatbotOcrUpload(input, actorId))
		})
	}

	@Implement(v1.admin.discardChatbotOcrUpload)
	async discardChatbotOcrUpload(@Session() session: UserSession) {
		return implement(v1.admin.discardChatbotOcrUpload).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			await runOrpcHandler(() => this.service.discardChatbotOcrUpload(input.id, actorId))
			return { ok: true as const }
		})
	}

	@Implement(v1.admin.extractChatbotDocumentText)
	async extractChatbotDocumentText() {
		return implement(v1.admin.extractChatbotDocumentText).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.extractChatbotDocumentText(input))
		})
	}

	@Implement(v1.admin.listPendingChatbotDocumentUploads)
	async listPendingChatbotDocumentUploads() {
		return implement(v1.admin.listPendingChatbotDocumentUploads).handler(async () => {
			return this.service.listPendingChatbotDocumentUploads()
		})
	}

	@Implement(v1.admin.approveChatbotDocumentUpload)
	async approveChatbotDocumentUpload(@Session() session: UserSession) {
		return implement(v1.admin.approveChatbotDocumentUpload).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.approveChatbotDocumentUpload(input, actorId))
		})
	}

	@Implement(v1.admin.discardChatbotDocumentUpload)
	async discardChatbotDocumentUpload(@Session() session: UserSession) {
		return implement(v1.admin.discardChatbotDocumentUpload).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			await runOrpcHandler(() => this.service.discardChatbotDocumentUpload(input.id, actorId))
			return { ok: true as const }
		})
	}

	@Implement(v1.admin.listIntegrationApiKeys)
	async listIntegrationApiKeys() {
		return implement(v1.admin.listIntegrationApiKeys).handler(async () => {
			return this.service.listIntegrationApiKeys()
		})
	}

	@Implement(v1.admin.createIntegrationApiKey)
	async createIntegrationApiKey(@Session() session: UserSession) {
		return implement(v1.admin.createIntegrationApiKey).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.createIntegrationApiKey(input, actorId))
		})
	}

	@Implement(v1.admin.revokeIntegrationApiKey)
	async revokeIntegrationApiKey(@Session() session: UserSession) {
		return implement(v1.admin.revokeIntegrationApiKey).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.revokeIntegrationApiKey(input.id, actorId))
		})
	}

	@Implement(v1.admin.revealIntegrationApiKey)
	async revealIntegrationApiKey(@Session() session: UserSession) {
		return implement(v1.admin.revealIntegrationApiKey).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.revealIntegrationApiKey(input.id, actorId))
		})
	}

	@Implement(v1.admin.updateIntegrationApiKey)
	async updateIntegrationApiKey(@Session() session: UserSession) {
		return implement(v1.admin.updateIntegrationApiKey).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.updateIntegrationApiKey(input, actorId))
		})
	}

	@Implement(v1.admin.rotateIntegrationWebhookSecret)
	async rotateIntegrationWebhookSecret(@Session() session: UserSession) {
		return implement(v1.admin.rotateIntegrationWebhookSecret).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.rotateIntegrationWebhookSecret(input.id, actorId))
		})
	}

	@Implement(v1.admin.listIntegrationEnps)
	async listIntegrationEnps() {
		return implement(v1.admin.listIntegrationEnps).handler(async ({ input }) => {
			return runOrpcHandler(() => this.externalApi.listEnps(input))
		})
	}

	@Implement(v1.admin.getIntegrationEnp)
	async getIntegrationEnp() {
		return implement(v1.admin.getIntegrationEnp).handler(async ({ input }) => {
			return runOrpcHandler(() => this.externalApi.getEnp(input))
		})
	}

	@Roles("admin", "super_admin")
	@Implement(v1.admin.grantQreditsToEnp)
	async grantQreditsToEnp(@Session() session: UserSession) {
		return implement(v1.admin.grantQreditsToEnp).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.grantQreditsToEnp(input, actorId)
		})
	}

	@Roles("super_admin")
	@Implement(v1.admin.listNotarizedDocumentBackfills)
	async listNotarizedDocumentBackfills() {
		return implement(v1.admin.listNotarizedDocumentBackfills).handler(async ({ input }) => {
			return runOrpcHandler(() => this.notarizedBackfill.list(input))
		})
	}

	@Roles("super_admin")
	@Implement(v1.admin.backfillNotarizedDocument)
	async backfillNotarizedDocument(@Session() session: UserSession) {
		return implement(v1.admin.backfillNotarizedDocument).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() =>
				this.notarizedBackfill.backfillOne(input.quicksignProjectId, actorId)
			)
		})
	}

	@Roles("super_admin")
	@Implement(v1.admin.backfillNotarizedDocumentsBatch)
	async backfillNotarizedDocumentsBatch(@Session() session: UserSession) {
		return implement(v1.admin.backfillNotarizedDocumentsBatch).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.notarizedBackfill.backfillBatch(input, actorId))
		})
	}
}

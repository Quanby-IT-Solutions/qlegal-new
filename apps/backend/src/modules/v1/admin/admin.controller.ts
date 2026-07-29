import { Controller, Req, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { FirmCreditsService } from "../firm-credits/firm-credits.service"
import { applyCommonScenario, getMockScenario } from "../mock-data/mock-scenario.util"
import { AdminService } from "./admin.service"

@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("admin", "super_admin")
export class AdminController {
	constructor(
		private readonly service: AdminService,
		private readonly firmCredits: FirmCreditsService
	) {}

	@Implement(v1.admin.dashboard)
	async dashboard(@Req() req: Request) {
		return implement(v1.admin.dashboard).handler(async () => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Admin Dashboard")
			return this.service.getDashboardStats()
		})
	}

	@Implement(v1.admin.listUsers)
	async listUsers(@Req() req: Request) {
		return implement(v1.admin.listUsers).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Admin Users")
			return this.service.listUsers()
		})
	}

	@Implement(v1.admin.listSecretaries)
	@Roles("admin", "super_admin")
	async listSecretaries(@Req() req: Request) {
		return implement(v1.admin.listSecretaries).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Secretaries")
			return this.service.listSecretaries()
		})
	}

	@Implement(v1.admin.createSecretary)
	@Roles("admin", "super_admin")
	async createSecretary(@Session() session: UserSession) {
		return implement(v1.admin.createSecretary).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.createSecretary(input, actorId)
		})
	}

	@Implement(v1.admin.deactivateSecretary)
	@Roles("admin", "super_admin")
	async deactivateSecretary(@Session() session: UserSession) {
		return implement(v1.admin.deactivateSecretary).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.deactivateSecretary(input.secretaryUserId, actorId)
		})
	}

	@Implement(v1.admin.listSecretaryAssignableEnps)
	@Roles("admin", "super_admin")
	async listSecretaryAssignableEnps(@Req() req: Request) {
		return implement(v1.admin.listSecretaryAssignableEnps).handler(async () => {
			return this.service.listSecretaryAssignableEnps(req.qlegalSessionContext?.role)
		})
	}

	@Implement(v1.admin.getFirmDashboard)
	@Roles("admin", "super_admin", "sub_org_admin")
	async getFirmDashboard() {
		return implement(v1.admin.getFirmDashboard).handler(async () => {
			return this.service.getFirmDashboard()
		})
	}

	@Implement(v1.admin.listFirmEnps)
	@Roles("admin", "super_admin")
	async listFirmEnps() {
		return implement(v1.admin.listFirmEnps).handler(async () => {
			return this.service.listFirmEnps()
		})
	}

	@Implement(v1.admin.assignSecretaryEnp)
	@Roles("admin", "super_admin")
	async assignSecretaryEnp(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.admin.assignSecretaryEnp).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.assignSecretaryEnp(
				input.secretaryUserId,
				input.enpUserId,
				actorId,
				req.qlegalSessionContext?.role
			)
		})
	}

	@Implement(v1.admin.unassignSecretaryEnp)
	@Roles("admin", "super_admin")
	async unassignSecretaryEnp(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.admin.unassignSecretaryEnp).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.unassignSecretaryEnp(
				input.secretaryUserId,
				input.enpUserId,
				actorId,
				req.qlegalSessionContext?.role
			)
		})
	}

	@Implement(v1.admin.updateUserRole)
	async updateUserRole(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.updateUserRole).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "User Role")
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.updateUserRole(input.userId, input.role, actorId)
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

	@Implement(v1.admin.identityAudits)
	async identityAudits(@Req() req: Request) {
		return implement(v1.admin.identityAudits).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Identity Audits")
			return this.service.listIdentityAudits()
		})
	}

	@Implement(v1.admin.reviewIdentity)
	async reviewIdentity(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.reviewIdentity).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Identity Review")
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.reviewIdentity(input.auditId, input.decision, input.notes, actorId)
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

	@Implement(v1.admin.listPayments)
	async listPayments() {
		return implement(v1.admin.listPayments).handler(async () => {
			return this.service.listPayments()
		})
	}

	@Implement(v1.admin.markPaymentPaid)
	async markPaymentPaid(@Session() session: UserSession) {
		return implement(v1.admin.markPaymentPaid).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.markPaymentPaid(input.paymentIntentId, actorId)
		})
	}

	@Implement(v1.admin.listRefundRequests)
	async listRefundRequests() {
		return implement(v1.admin.listRefundRequests).handler(async ({ input }) => {
			return this.service.listRefundRequests(input.status)
		})
	}

	@Implement(v1.admin.approveRefundRequest)
	async approveRefundRequest(@Session() session: UserSession) {
		return implement(v1.admin.approveRefundRequest).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.approveRefundRequest(input.requestId, actorId)
		})
	}

	@Implement(v1.admin.rejectRefundRequest)
	async rejectRefundRequest(@Session() session: UserSession) {
		return implement(v1.admin.rejectRefundRequest).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.rejectRefundRequest(input.requestId, input.reason, actorId)
		})
	}

	@Implement(v1.admin.refundPayment)
	async refundPayment(@Session() session: UserSession) {
		return implement(v1.admin.refundPayment).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.refundPayment(input.paymentIntentId, input.reason, actorId)
		})
	}

	@Implement(v1.admin.listSubOrgs)
	@Roles("admin", "super_admin")
	async listSubOrgs(@Req() req: Request) {
		return implement(v1.admin.listSubOrgs).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Sub-Organizations")
			return this.service.listSubOrgs()
		})
	}

	@Implement(v1.admin.createSubOrg)
	@Roles("super_admin")
	async createSubOrg(@Session() session: UserSession) {
		return implement(v1.admin.createSubOrg).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.createSubOrg(input, actorId)
		})
	}

	@Implement(v1.admin.updateSubOrg)
	@Roles("admin", "super_admin")
	async updateSubOrg(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.updateSubOrg).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.updateSubOrg(input, actorId, req.qlegalSessionContext?.role)
		})
	}

	@Implement(v1.admin.softDeleteSubOrg)
	@Roles("super_admin")
	async softDeleteSubOrg(@Session() session: UserSession) {
		return implement(v1.admin.softDeleteSubOrg).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.softDeleteSubOrg(input.subOrgId, actorId)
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

	@Implement(v1.admin.getFirmCredits)
	async getFirmCredits(@Req() req: Request) {
		return implement(v1.admin.getFirmCredits).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Firm credits")
			return this.firmCredits.getWallet(input.subOrgId)
		})
	}

	@Implement(v1.admin.ensureFirmCredits)
	async ensureFirmCredits(@Req() req: Request) {
		return implement(v1.admin.ensureFirmCredits).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Ensure firm credits")
			return this.firmCredits.ensureWallet(input.subOrgId)
		})
	}

	@Implement(v1.admin.topUpFirmCredits)
	async topUpFirmCredits(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.topUpFirmCredits).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Top up firm credits")
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.firmCredits.topUp({
				subOrgId: input.subOrgId,
				credits: input.credits,
				actorUserId: actorId,
				note: input.note,
			})
		})
	}

	@Implement(v1.admin.listFirmCreditsLedger)
	async listFirmCreditsLedger(@Req() req: Request) {
		return implement(v1.admin.listFirmCreditsLedger).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return { items: [] }
			applyCommonScenario(scenario, "Firm credits ledger")
			return this.firmCredits.listLedger(input.subOrgId, input.limit)
		})
	}

	@Implement(v1.admin.listFirmCreditTopUpRequests)
	@Roles("super_admin")
	async listFirmCreditTopUpRequests(@Req() req: Request) {
		return implement(v1.admin.listFirmCreditTopUpRequests).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return { items: [] }
			applyCommonScenario(scenario, "Firm credit top-up requests")
			return this.firmCredits.listTopUpRequests({
				status: input.status,
				limit: input.limit,
			})
		})
	}

	@Implement(v1.admin.quoteFirmCreditTopUpRequest)
	@Roles("super_admin")
	async quoteFirmCreditTopUpRequest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.quoteFirmCreditTopUpRequest).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Quote firm credit top-up")
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.firmCredits.quoteTopUpRequest(actorId, input)
		})
	}

	@Implement(v1.admin.confirmFirmCreditTopUpPayment)
	@Roles("super_admin")
	async confirmFirmCreditTopUpPayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.confirmFirmCreditTopUpPayment).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Confirm firm credit top-up payment")
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.firmCredits.confirmTopUpPayment(actorId, input)
		})
	}

	@Implement(v1.admin.rejectFirmCreditTopUpRequest)
	@Roles("super_admin")
	async rejectFirmCreditTopUpRequest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.rejectFirmCreditTopUpRequest).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Reject firm credit top-up")
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.firmCredits.rejectTopUpRequest(actorId, input)
		})
	}

	@Implement(v1.admin.getDoconchainOrgCredits)
	@Roles("super_admin")
	async getDoconchainOrgCredits(@Req() req: Request) {
		return implement(v1.admin.getDoconchainOrgCredits).handler(async () => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "DocOnChain org credits")
			return this.service.getDoconchainOrgCredits()
		})
	}

	@Implement(v1.admin.transferDoconchainCredits)
	@Roles("super_admin")
	async transferDoconchainCredits(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.transferDoconchainCredits).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Transfer DocOnChain credits")
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.transferDoconchainCredits(input, actorId)
		})
	}

	@Implement(v1.admin.addDoconchainMember)
	@Roles("admin", "super_admin")
	async addDoconchainMember(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.addDoconchainMember).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Add DocOnChain member")
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.addDoconchainMember(input, actorId)
		})
	}

	@Implement(v1.admin.listDoconchainSubOrgMembers)
	@Roles("admin", "super_admin")
	async listDoconchainSubOrgMembers(@Req() req: Request) {
		return implement(v1.admin.listDoconchainSubOrgMembers).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") {
				return {
					subOrgId: input.subOrgId,
					doconchainSubOrgUuid: "00000000-0000-0000-0000-000000000000",
					members: [],
				}
			}
			applyCommonScenario(scenario, "List DocOnChain sub-org members")
			return this.service.listDoconchainSubOrgMembers(input.subOrgId)
		})
	}

	@Implement(v1.admin.moveDoconchainMemberToParent)
	@Roles("admin", "super_admin")
	async moveDoconchainMemberToParent(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.moveDoconchainMemberToParent).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Move DocOnChain member to parent")
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.moveDoconchainMemberToParent(input, actorId)
		})
	}
}

import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"

import { applyCommonScenario, getMockScenario } from "../mock-data/mock-scenario.util"

import { AdminService } from "./admin.service"

@Controller()
export class AdminController {
	constructor(private readonly service: AdminService) {}

	@Implement(v1.admin.dashboard)
	async dashboard(@Req() req: any) {
		return implement(v1.admin.dashboard).handler(async () => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Admin Dashboard")
			return this.service.getDashboardStats()
		})
	}

	@Implement(v1.admin.listUsers)
	async listUsers(@Req() req: any) {
		return implement(v1.admin.listUsers).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Admin Users")
			return this.service.listUsers()
		})
	}

	@Implement(v1.admin.updateUserRole)
	async updateUserRole(@Req() req: any) {
		return implement(v1.admin.updateUserRole).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "User Role")
			return this.service.updateUserRole(input.userId, input.role)
		})
	}

	@Implement(v1.admin.identityAudits)
	async identityAudits(@Req() req: any) {
		return implement(v1.admin.identityAudits).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Identity Audits")
			return this.service.listIdentityAudits()
		})
	}

	@Implement(v1.admin.reviewIdentity)
	async reviewIdentity(@Req() req: any) {
		return implement(v1.admin.reviewIdentity).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Identity Review")
			return this.service.reviewIdentity(input.auditId, input.decision, input.notes)
		})
	}

	@Implement(v1.admin.scSyncStatus)
	async scSyncStatus(@Req() req: any) {
		return implement(v1.admin.scSyncStatus).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "SC Sync Status")
			return this.service.getScSyncStatuses()
		})
	}
}

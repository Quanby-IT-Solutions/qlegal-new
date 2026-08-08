import { Controller, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { PlatformModulesService } from "./platform-modules.service"

@Controller()
export class PlatformModulesController {
	constructor(private readonly service: PlatformModulesService) {}

	@Implement(v1.platformModules.getCommissionApplications)
	@AllowAnonymous()
	async getCommissionApplications() {
		return implement(v1.platformModules.getCommissionApplications).handler(async () => {
			return this.service.getCommissionApplications()
		})
	}

	@Implement(v1.platformModules.setCommissionApplications)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async setCommissionApplications(@Session() session: UserSession) {
		return implement(v1.platformModules.setCommissionApplications).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setCommissionApplications(input, actorId)
		})
	}
}

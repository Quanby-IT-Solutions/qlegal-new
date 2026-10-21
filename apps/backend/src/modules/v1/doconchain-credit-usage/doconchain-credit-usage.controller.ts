import { Controller, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { DoconchainCreditUsageService } from "./doconchain-credit-usage.service"

@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("super_admin")
export class DoconchainCreditUsageController {
	constructor(private readonly service: DoconchainCreditUsageService) {}

	@Implement(v1.doconchainCreditUsage.listForAdmin)
	async listForAdmin() {
		return implement(v1.doconchainCreditUsage.listForAdmin).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.listForAdmin(input))
		})
	}
}

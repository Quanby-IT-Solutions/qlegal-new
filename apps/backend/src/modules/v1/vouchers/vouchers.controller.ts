import { Controller, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { VouchersService } from "./vouchers.service"

function requireUserId(session: UserSession): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
export class VouchersController {
	constructor(private readonly service: VouchersService) {}

	@Roles("super_admin")
	@Implement(v1.vouchers.generate)
	async generate(@Session() session: UserSession) {
		return implement(v1.vouchers.generate).handler(async ({ input }) => {
			const actorId = requireUserId(session)
			return runOrpcHandler(() => this.service.generate(input, actorId))
		})
	}

	@Roles("super_admin")
	@Implement(v1.vouchers.list)
	async list() {
		return implement(v1.vouchers.list).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.list(input))
		})
	}

	@Roles("super_admin")
	@Implement(v1.vouchers.revoke)
	async revoke() {
		return implement(v1.vouchers.revoke).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.revoke(input.id))
		})
	}

	@Roles("enp")
	@Implement(v1.vouchers.redeem)
	async redeem(@Session() session: UserSession) {
		return implement(v1.vouchers.redeem).handler(async ({ input }) => {
			const userId = requireUserId(session)
			return runOrpcHandler(() => this.service.redeem(userId, input.code))
		})
	}
}

import { Controller, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { AdminManualIdentityService } from "./admin-manual-identity.service"

function actorIdOf(session: UserSession): string {
	const actorId = session.user?.id
	if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return actorId
}

/** Manual government ID for IDs HyperVerge does not support. Super Admin only. */
@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("super_admin")
export class AdminManualIdentityController {
	constructor(private readonly service: AdminManualIdentityService) {}

	@Implement(v1.admin.getUserManualIdentity)
	getUserManualIdentity(@Session() session: UserSession) {
		return implement(v1.admin.getUserManualIdentity).handler(async ({ input }) => {
			actorIdOf(session)
			return this.service.getSummary(input.userId)
		})
	}

	@Implement(v1.admin.saveUserManualIdentity)
	saveUserManualIdentity(@Session() session: UserSession) {
		return implement(v1.admin.saveUserManualIdentity).handler(async ({ input }) =>
			this.service.save(input, actorIdOf(session))
		)
	}
}

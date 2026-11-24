import { Controller, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { StaffConsultationsService } from "./staff-consultations.service"

function requireActorId(session: UserSession): string {
	const actorId = session.user?.id
	if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return actorId
}

@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("sales", "super_admin")
export class StaffConsultationsController {
	constructor(private readonly service: StaffConsultationsService) {}

	@Implement(v1.staffConsultations.searchClients)
	async searchClients() {
		return implement(v1.staffConsultations.searchClients).handler(({ input }) =>
			runOrpcHandler(() => this.service.searchClients(input))
		)
	}

	@Implement(v1.staffConsultations.searchProfessionals)
	async searchProfessionals() {
		return implement(v1.staffConsultations.searchProfessionals).handler(({ input }) =>
			runOrpcHandler(() => this.service.searchProfessionals(input))
		)
	}

	@Implement(v1.staffConsultations.listOpenSlots)
	async listOpenSlots() {
		return implement(v1.staffConsultations.listOpenSlots).handler(({ input }) =>
			runOrpcHandler(() => this.service.listOpenSlots(input))
		)
	}

	@Implement(v1.staffConsultations.create)
	async create(@Session() session: UserSession) {
		return implement(v1.staffConsultations.create).handler(({ input }) =>
			runOrpcHandler(() => this.service.create(input, requireActorId(session)))
		)
	}
}

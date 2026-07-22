import { Controller, Req, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { applyCommonScenario, getMockScenario } from "../mock-data/mock-scenario.util"
import { SecretaryService } from "./secretary.service"

@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("secretary")
export class SecretaryController {
	constructor(private readonly service: SecretaryService) {}

	private userId(session: UserSession): string {
		const userId = session.user?.id
		if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return userId
	}

	@Implement(v1.secretary.overview)
	async overview(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.secretary.overview).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Secretary Overview")
			return this.service.overview(this.userId(session), input.enpUserId)
		})
	}

	@Implement(v1.secretary.appointments)
	async appointments(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.secretary.appointments).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Secretary Appointments")
			return this.service.appointments(this.userId(session), input)
		})
	}

	@Implement(v1.secretary.documentReviews)
	async documentReviews(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.secretary.documentReviews).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Secretary Document Reviews")
			return this.service.documentReviews(this.userId(session), input)
		})
	}

	@Implement(v1.secretary.quicksign)
	async quicksign(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.secretary.quicksign).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Secretary QuickSign")
			return this.service.quicksign(this.userId(session), input)
		})
	}

	@Implement(v1.secretary.enbAccess)
	async enbAccess(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.secretary.enbAccess).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Secretary ENB Access")
			return this.service.enbAccess(this.userId(session), input)
		})
	}

	@Implement(v1.secretary.registry)
	async registry(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.secretary.registry).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Secretary Registry")
			return this.service.registry(this.userId(session), input)
		})
	}

	@Implement(v1.secretary.reports)
	async reports(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.secretary.reports).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Secretary Reports")
			return this.service.reports(this.userId(session), input)
		})
	}
}

import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import {
	applyCommonScenario,
	applyQuicksignPlotScenario,
	getMockScenario,
} from "../mock-data/mock-scenario.util"
import { QuicksignService } from "./quicksign.service"

@Controller()
export class QuicksignController {
	constructor(private readonly service: QuicksignService) {}

	@Implement(v1.quicksign.list)
	async list(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.quicksign.list).handler(async ({ context }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "QuickSign Projects")
			const qlegal = (context as { qlegal: QlegalSessionContext | null }).qlegal
			return this.service.list(qlegal)
		})
	}

	@Implement(v1.quicksign.get)
	async get(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.quicksign.get).handler(async ({ input, context }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "QuickSign Project")
			const qlegal = (context as { qlegal: QlegalSessionContext | null }).qlegal
			return this.service.getOne(qlegal, input.id)
		})
	}

	@Implement(v1.quicksign.create)
	async create(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.quicksign.create).handler(async ({ input, context }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "QuickSign Project")
			const qlegal = (context as { qlegal: QlegalSessionContext | null }).qlegal
			return this.service.create(qlegal, input)
		})
	}

	@Implement(v1.quicksign.addSigner)
	async addSigner(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.quicksign.addSigner).handler(async ({ input, context }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "QuickSign Project")
			const qlegal = (context as { qlegal: QlegalSessionContext | null }).qlegal
			return this.service.addSigner(qlegal, input)
		})
	}

	@Implement(v1.quicksign.getPlotLink)
	async getPlotLink(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.quicksign.getPlotLink).handler(async ({ input, context }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "QuickSign Project")
			applyQuicksignPlotScenario(scenario)
			const qlegal = (context as { qlegal: QlegalSessionContext | null }).qlegal
			return this.service.getPlotLink(qlegal, input.id)
		})
	}

	@Implement(v1.quicksign.completePlotting)
	async completePlotting(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.quicksign.completePlotting).handler(async ({ input, context }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "QuickSign Project")
			const qlegal = (context as { qlegal: QlegalSessionContext | null }).qlegal
			return this.service.completePlotting(qlegal, input.id)
		})
	}

	@Implement(v1.quicksign.retryDcProject)
	async retryDcProject(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.quicksign.retryDcProject).handler(async ({ input, context }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "QuickSign Project")
			const qlegal = (context as { qlegal: QlegalSessionContext | null }).qlegal
			return this.service.retryDcProject(qlegal, input.id)
		})
	}

	@Implement(v1.quicksign.finalize)
	async finalize(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.quicksign.finalize).handler(async ({ input, context }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "QuickSign Project")
			const qlegal = (context as { qlegal: QlegalSessionContext | null }).qlegal
			return this.service.finalize(qlegal, input)
		})
	}
}

import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { v1 } from "@/config/api-versions.config"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { applyCommonScenario, applyDelay, getMockScenario } from "../mock-data/mock-scenario.util"

import { RegistryService } from "./registry.service"

function requireEnp(session: UserSession, context: unknown): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	const qlegal = (context as { qlegal: QlegalSessionContext | null }).qlegal
	if (qlegal?.role !== "enp") {
		throw new ORPCError("FORBIDDEN", { message: "Notary (ENP) access required" })
	}
	return userId
}

@Controller()
export class RegistryController {
	constructor(private readonly service: RegistryService) {}

	@Implement(v1.registry.list)
	async list(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.list).handler(async ({ context }) => {
			const enpUserId = requireEnp(session, context)
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Registry Acts")
			return this.service.findAllForEnp(enpUserId)
		})
	}

	@Implement(v1.registry.get)
	async get(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.get).handler(async ({ input, context }) => {
			const enpUserId = requireEnp(session, context)
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Registry Act")
			return this.service.findOneForEnp(enpUserId, input.id)
		})
	}

	@Implement(v1.registry.create)
	async create(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.create).handler(async ({ input, context }) => {
			const enpUserId = requireEnp(session, context)
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Registry Act")
			return this.service.create(enpUserId, input)
		})
	}

	@Implement(v1.registry.finalizeSessionDraft)
	async finalizeSessionDraft(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.finalizeSessionDraft).handler(async ({ input, context }) => {
			const enpUserId = requireEnp(session, context)
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Registry Act")
			return this.service.finalizeSessionDraft(enpUserId, input)
		})
	}

	@Implement(v1.registry.bulkScSync)
	async bulkScSync(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.bulkScSync).handler(async ({ input, context }) => {
			const enpUserId = requireEnp(session, context)
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "SC Sync")
			if (scenario === "sc_sync_fail") {
				return {
					submitted: 0,
					failed: input.actIds.length,
					results: input.actIds.map(id => ({
						actId: id,
						success: false,
						error: "SC API unavailable (mock scenario)",
					})),
				}
			}
			await applyDelay(scenario)
			return this.service.bulkScSync(enpUserId, input.actIds)
		})
	}
}

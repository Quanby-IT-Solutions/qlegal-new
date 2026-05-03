import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { v1 } from "@/config/api-versions.config"
import { env } from "@/config/env.config"
import { AuditEvent } from "@/shared/decorators/audit-event.decorator"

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
	constructor(
		private readonly service: RegistryService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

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
	@AuditEvent({ eventType: "registry.act_created", targetTable: "registry_acts" })
	async create(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.create).handler(async ({ input, context }) => {
			const enpUserId = requireEnp(session, context)
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Registry Act")
			return this.service.create(enpUserId, input)
		})
	}

	@Implement(v1.registry.finalizeSessionDraft)
	@AuditEvent({ eventType: "registry.finalize_session_draft", targetTable: "registry_acts" })
	async finalizeSessionDraft(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.finalizeSessionDraft).handler(async ({ input, context }) => {
			const enpUserId = requireEnp(session, context)
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Registry Act")
			return this.service.finalizeSessionDraft(enpUserId, input)
		})
	}

	@Implement(v1.registry.bulkScSync)
	@AuditEvent({ eventType: "registry.sc_bulk_sync", targetTable: "registry_acts" })
	async bulkScSync(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.bulkScSync).handler(async ({ input, context }) => {
			const enpUserId = requireEnp(session, context)
			this.rateLimit.check(`registry-sc-bulk:${enpUserId}`, {
				limit: env.REGISTRY_SC_SYNC_RATE_LIMIT_MAX,
				windowMs: env.REGISTRY_SC_SYNC_RATE_LIMIT_WINDOW_MS,
				message: "SC sync rate limit exceeded for this notary. Try again later.",
			})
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

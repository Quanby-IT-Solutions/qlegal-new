import { Controller, Req, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { getClientIp } from "@/common/http/client-ip"
import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { v1 } from "@/config/api-versions.config"
import { env } from "@/config/env.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import {
	EnterprisePrefilledFormsService,
	hashPreparedEnterpriseToken,
} from "./enterprise-prefilled-forms.service"

function requireActorId(session: UserSession): string {
	const actorId = session.user?.id
	if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return actorId
}

@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("sales", "super_admin")
export class EnterprisePrefilledFormsController {
	constructor(private readonly service: EnterprisePrefilledFormsService) {}

	@Implement(v1.enterprisePrefilledForms.getBySalesLead)
	async getBySalesLead() {
		return implement(v1.enterprisePrefilledForms.getBySalesLead).handler(({ input }) =>
			runOrpcHandler(() => this.service.getBySalesLead(input.salesLeadId))
		)
	}

	@Implement(v1.enterprisePrefilledForms.getByConversation)
	async getByConversation(@Session() session: UserSession) {
		return implement(v1.enterprisePrefilledForms.getByConversation).handler(({ input }) =>
			runOrpcHandler(() =>
				this.service.getByConversation(input.conversationId, requireActorId(session))
			)
		)
	}

	@Implement(v1.enterprisePrefilledForms.createDraft)
	async createDraft(@Session() session: UserSession) {
		return implement(v1.enterprisePrefilledForms.createDraft).handler(({ input }) =>
			runOrpcHandler(() => this.service.createDraft(input, requireActorId(session)))
		)
	}

	@Implement(v1.enterprisePrefilledForms.createDraftForConversation)
	async createDraftForConversation(@Session() session: UserSession) {
		return implement(v1.enterprisePrefilledForms.createDraftForConversation).handler(({ input }) =>
			runOrpcHandler(() => this.service.createDraft(input, requireActorId(session)))
		)
	}

	@Implement(v1.enterprisePrefilledForms.createStandaloneDraft)
	async createStandaloneDraft(@Session() session: UserSession) {
		return implement(v1.enterprisePrefilledForms.createStandaloneDraft).handler(({ input }) =>
			runOrpcHandler(() => this.service.createDraft(input, requireActorId(session)))
		)
	}

	@Implement(v1.enterprisePrefilledForms.getById)
	async getById() {
		return implement(v1.enterprisePrefilledForms.getById).handler(({ input }) =>
			runOrpcHandler(() => this.service.getById(input.id))
		)
	}

	@Implement(v1.enterprisePrefilledForms.updateDraft)
	async updateDraft(@Session() session: UserSession) {
		return implement(v1.enterprisePrefilledForms.updateDraft).handler(({ input }) =>
			runOrpcHandler(() => this.service.updateDraft(input, requireActorId(session)))
		)
	}

	@Implement(v1.enterprisePrefilledForms.deleteDraft)
	async deleteDraft(@Session() session: UserSession) {
		return implement(v1.enterprisePrefilledForms.deleteDraft).handler(({ input }) =>
			runOrpcHandler(() => this.service.deleteDraft(input, requireActorId(session)))
		)
	}

	@Implement(v1.enterprisePrefilledForms.createLink)
	async createLink(@Session() session: UserSession) {
		return implement(v1.enterprisePrefilledForms.createLink).handler(({ input }) =>
			runOrpcHandler(() => this.service.createLink(input, requireActorId(session)))
		)
	}

	@Implement(v1.enterprisePrefilledForms.revokeLink)
	async revokeLink(@Session() session: UserSession) {
		return implement(v1.enterprisePrefilledForms.revokeLink).handler(({ input }) =>
			runOrpcHandler(() => this.service.revokeLink(input, requireActorId(session)))
		)
	}
}

@Controller()
export class PublicEnterprisePrefilledFormsController {
	constructor(
		private readonly service: EnterprisePrefilledFormsService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	@AllowAnonymous()
	@Implement(v1.enterprisePrefilledForms.resolve)
	async resolve(@Req() req: Request) {
		return implement(v1.enterprisePrefilledForms.resolve).handler(({ input }) =>
			this.withPublicRateLimit(input.token, req, () => this.service.resolve(input.token))
		)
	}

	@AllowAnonymous()
	@Implement(v1.enterprisePrefilledForms.uploadDocument)
	async uploadDocument(@Req() req: Request) {
		return implement(v1.enterprisePrefilledForms.uploadDocument).handler(({ input }) =>
			this.withPublicRateLimit(input.token, req, () => this.service.uploadDocument(input))
		)
	}

	@AllowAnonymous()
	@Implement(v1.enterprisePrefilledForms.submit)
	async submit(@Req() req: Request) {
		return implement(v1.enterprisePrefilledForms.submit).handler(({ input }) =>
			this.withPublicRateLimit(input.token, req, () => this.service.submit(input))
		)
	}

	private async withPublicRateLimit<T>(token: string, req: Request, action: () => Promise<T>) {
		const ip = getClientIp(req)
		await this.rateLimit.check(`enterprise-prepared:${hashPreparedEnterpriseToken(token)}:${ip}`, {
			limit: env.ENTERPRISE_PREPARED_FORM_RATE_LIMIT_MAX,
			windowMs: env.ENTERPRISE_PREPARED_FORM_RATE_LIMIT_WINDOW_MS,
			message: "Too many prepared form requests. Try again later.",
		})
		return runOrpcHandler(action)
	}
}

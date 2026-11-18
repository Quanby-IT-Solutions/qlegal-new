import { Controller, Req, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { AdminProfessionalsService } from "./admin-professionals.service"

/** Per-actor limits on the audited procedures (plan §5 PII). */
const DETAIL_LIMIT = { limit: 30, windowMs: 60_000 }
const DOCUMENT_LIMIT = { limit: 30, windowMs: 60_000 }

function actorOf(req: Request, session: UserSession) {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return { userId, role: req.qlegalSessionContext?.role ?? null }
}

/**
 * T-008 §3.5: professionals dossier. Super Admin and Operations Admin only; Operations Admin is
 * granted per handler, never at class level (AC-03).
 */
@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("super_admin")
export class AdminProfessionalsController {
	constructor(
		private readonly service: AdminProfessionalsService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	@Roles("super_admin", "maxwell")
	@Implement(v1.admin.listProfessionals)
	listProfessionals() {
		return implement(v1.admin.listProfessionals).handler(async ({ input }) =>
			this.service.list(input)
		)
	}

	@Roles("super_admin", "maxwell")
	@Implement(v1.admin.getProfessional)
	getProfessional(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.getProfessional).handler(async ({ input }) => {
			const actor = actorOf(req, session)
			await this.rateLimit.check(`professional-dossier:${actor.userId}`, {
				...DETAIL_LIMIT,
				message: "Too many requests. Try again in a minute.",
			})
			return this.service.get(actor, input.userId)
		})
	}

	@Roles("super_admin", "maxwell")
	@Implement(v1.admin.getProfessionalDocumentAccess)
	getProfessionalDocumentAccess(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.admin.getProfessionalDocumentAccess).handler(async ({ input }) => {
			const actor = actorOf(req, session)
			await this.rateLimit.check(`professional-document:${actor.userId}`, {
				...DOCUMENT_LIMIT,
				message: "Too many requests. Try again in a minute.",
			})
			return this.service.getDocumentAccess(actor, input)
		})
	}
}

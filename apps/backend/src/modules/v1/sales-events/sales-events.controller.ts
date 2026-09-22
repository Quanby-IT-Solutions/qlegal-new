import { Controller, Req, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { getClientIp } from "@/common/http/client-ip"
import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { SalesEventsService } from "./sales-events.service"

function requireActorId(session: UserSession): string {
	const actorId = session.user?.id
	if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return actorId
}

@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("sales", "super_admin")
export class SalesEventsController {
	constructor(private readonly service: SalesEventsService) {}

	@Implement(v1.salesEvent.list)
	async list() {
		return implement(v1.salesEvent.list).handler(({ input }) =>
			runOrpcHandler(() => this.service.list(input))
		)
	}

	@Implement(v1.salesEvent.get)
	async get() {
		return implement(v1.salesEvent.get).handler(({ input }) =>
			runOrpcHandler(() => this.service.get(input))
		)
	}

	@Implement(v1.salesEvent.create)
	async create(@Session() session: UserSession) {
		return implement(v1.salesEvent.create).handler(({ input }) =>
			runOrpcHandler(() => this.service.create(input, requireActorId(session)))
		)
	}

	@Implement(v1.salesEvent.update)
	async update(@Session() session: UserSession) {
		return implement(v1.salesEvent.update).handler(({ input }) =>
			runOrpcHandler(() => this.service.update(input, requireActorId(session)))
		)
	}

	@Implement(v1.salesEvent.delete)
	async delete() {
		return implement(v1.salesEvent.delete).handler(({ input }) =>
			runOrpcHandler(() => this.service.delete(input))
		)
	}

	@Implement(v1.salesEvent.createQr)
	async createQr(@Session() session: UserSession) {
		return implement(v1.salesEvent.createQr).handler(({ input }) =>
			runOrpcHandler(() => this.service.createQr(input, requireActorId(session)))
		)
	}

	@Implement(v1.salesEvent.revokeQr)
	async revokeQr() {
		return implement(v1.salesEvent.revokeQr).handler(({ input }) =>
			runOrpcHandler(() => this.service.revokeQr(input))
		)
	}

	@Implement(v1.salesEvent.stats)
	async stats() {
		return implement(v1.salesEvent.stats).handler(({ input }) =>
			runOrpcHandler(() => this.service.stats(input))
		)
	}
}

@Controller()
@UseGuards(QlegalSessionGuard)
export class PublicSalesEventsController {
	constructor(private readonly service: SalesEventsService) {}

	@AllowAnonymous()
	@Implement(v1.salesEvent.resolvePublic)
	async resolvePublic() {
		return implement(v1.salesEvent.resolvePublic).handler(({ input }) =>
			runOrpcHandler(() => this.service.resolvePublic(input))
		)
	}

	@Implement(v1.salesEvent.signInPublic)
	async signInPublic(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.salesEvent.signInPublic).handler(({ input }) =>
			runOrpcHandler(() =>
				this.service.signInPublic(input, {
					userId: requireActorId(session),
					ipAddress: getClientIp(req),
					userAgent: req.headers["user-agent"] ?? null,
				})
			)
		)
	}
}

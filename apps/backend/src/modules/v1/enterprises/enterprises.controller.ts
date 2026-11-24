import { Controller, Req, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { EnterprisesService } from "./enterprises.service"

function sessionContext(req: Request): QlegalSessionContext {
	const ctx = req.qlegalSessionContext
	if (!ctx?.userId) {
		throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	}
	return ctx
}

@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("admin", "super_admin", "sub_org_admin")
export class EnterprisesController {
	constructor(private readonly service: EnterprisesService) {}

	@Implement(v1.enterprise.list)
	async list(@Req() req: Request) {
		return implement(v1.enterprise.list).handler(async () => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.list(ctx))
		})
	}

	@Implement(v1.enterprise.create)
	async create(@Req() req: Request) {
		return implement(v1.enterprise.create).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.create(input, ctx.userId, ctx))
		})
	}

	@Implement(v1.enterprise.move)
	async move(@Req() req: Request) {
		return implement(v1.enterprise.move).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.move(input, ctx.userId, ctx))
		})
	}

	@Implement(v1.enterprise.setStatus)
	async setStatus(@Req() req: Request) {
		return implement(v1.enterprise.setStatus).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.setStatus(input, ctx.userId, ctx))
		})
	}

	@Implement(v1.enterprise.resendAdminInvite)
	async resendAdminInvite(@Req() req: Request) {
		return implement(v1.enterprise.resendAdminInvite).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.resendAdminInvite(input.id, ctx.userId, ctx))
		})
	}

	@Implement(v1.enterprise.listMembers)
	async listMembers(@Req() req: Request) {
		return implement(v1.enterprise.listMembers).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.listMembers(input.id, ctx))
		})
	}

	@Implement(v1.enterprise.transferMember)
	async transferMember(@Req() req: Request) {
		return implement(v1.enterprise.transferMember).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.transferMember(input, ctx.userId, ctx))
		})
	}

	@Implement(v1.enterprise.removeMember)
	async removeMember(@Req() req: Request) {
		return implement(v1.enterprise.removeMember).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.removeMember(input, ctx.userId, ctx))
		})
	}

	@Implement(v1.enterprise.ensureEnpInvite)
	async ensureEnpInvite(@Req() req: Request) {
		return implement(v1.enterprise.ensureEnpInvite).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.ensureEnpInvite(input.id, ctx.userId, ctx))
		})
	}
}

@Controller()
export class EnterpriseEnpInviteController {
	constructor(private readonly service: EnterprisesService) {}

	@AllowAnonymous()
	@Implement(v1.enterprise.resolveEnpInvite)
	async resolveEnpInvite() {
		return implement(v1.enterprise.resolveEnpInvite).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.resolveEnpInvite(input.token))
		})
	}

	@UseGuards(QlegalSessionGuard)
	@Implement(v1.enterprise.claimEnpInvite)
	async claimEnpInvite(@Session() session: UserSession) {
		return implement(v1.enterprise.claimEnpInvite).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			return runOrpcHandler(() => this.service.claimEnpInvite(input.token, userId))
		})
	}
}

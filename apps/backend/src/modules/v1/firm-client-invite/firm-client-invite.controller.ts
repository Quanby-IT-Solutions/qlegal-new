import { Controller, NotFoundException, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { v1 } from "@/config/api-versions.config"

import { FirmClientInviteService } from "./firm-client-invite.service"

@Controller()
export class FirmClientInviteController {
	constructor(private readonly service: FirmClientInviteService) {}

	@Implement(v1.firmClientInvite.ensureJoinLink)
	async ensureJoinLink(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.firmClientInvite.ensureJoinLink).handler(async () => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.ensureJoinLink(req.qlegalSessionContext))
		})
	}

	@AllowAnonymous()
	@Implement(v1.firmClientInvite.resolve)
	async resolve() {
		return implement(v1.firmClientInvite.resolve).handler(async ({ input }) => {
			try {
				return await this.service.resolve(input.token)
			} catch (e) {
				if (e instanceof NotFoundException) {
					throw new ORPCError("NOT_FOUND", { message: e.message })
				}
				return runOrpcHandler(async () => {
					throw e
				})
			}
		})
	}

	@AllowAnonymous()
	@Implement(v1.firmClientInvite.accept)
	async accept(@Req() req: Request) {
		return implement(v1.firmClientInvite.accept).handler(async ({ input }) => {
			// Anonymous callers never attach an existing account (F1); a session attaches only itself.
			return runOrpcHandler(() => this.service.accept(input, req.qlegalSessionContext))
		})
	}

	@Implement(v1.firmClientInvite.leaveOrganization)
	async leaveOrganization(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.firmClientInvite.leaveOrganization).handler(async () => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.leaveOrganization(req.qlegalSessionContext))
		})
	}
}

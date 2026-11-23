import { Controller, NotFoundException, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { v1 } from "@/config/api-versions.config"

import { EnpClientInviteService } from "./enp-client-invite.service"

@Controller()
export class EnpClientInviteController {
	constructor(private readonly service: EnpClientInviteService) {}

	@Implement(v1.enpClientInvite.ensureJoinLink)
	async ensureJoinLink(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enpClientInvite.ensureJoinLink).handler(async () => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.ensureJoinLink(req.qlegalSessionContext))
		})
	}

	@AllowAnonymous()
	@Implement(v1.enpClientInvite.resolve)
	async resolve() {
		return implement(v1.enpClientInvite.resolve).handler(async ({ input }) => {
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

	@Implement(v1.enpClientInvite.accept)
	async accept(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enpClientInvite.accept).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.accept(req.qlegalSessionContext, input.token))
		})
	}
}

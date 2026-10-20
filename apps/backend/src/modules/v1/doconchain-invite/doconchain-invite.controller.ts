import { Controller, NotFoundException } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"
import { doconchainUserMessage } from "@/services/doconchain/lib/doconchain-user-message"

import { DoconchainInviteService } from "./doconchain-invite.service"

@Controller()
export class DoconchainInviteController {
	constructor(private readonly service: DoconchainInviteService) {}

	@AllowAnonymous()
	@Implement(v1.doconchainInvite.resolve)
	async resolve() {
		return implement(v1.doconchainInvite.resolve).handler(async ({ input }) => {
			try {
				return await this.service.resolve(input.token)
			} catch (e) {
				if (e instanceof NotFoundException) {
					throw new ORPCError("NOT_FOUND", { message: e.message })
				}
				const message = e instanceof Error ? e.message : "Failed to resolve invite"
				throw new ORPCError("BAD_REQUEST", { message })
			}
		})
	}

	@AllowAnonymous()
	@Implement(v1.doconchainInvite.submit)
	async submit() {
		return implement(v1.doconchainInvite.submit).handler(async ({ input }) => {
			try {
				return await this.service.submit(input)
			} catch (e) {
				if (e instanceof NotFoundException) {
					throw new ORPCError("NOT_FOUND", { message: e.message })
				}
				throw new ORPCError("BAD_REQUEST", {
					message: doconchainUserMessage(e, "invite.submit"),
				})
			}
		})
	}
}

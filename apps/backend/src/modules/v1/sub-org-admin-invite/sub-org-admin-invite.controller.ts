import { Controller, NotFoundException } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { v1 } from "@/config/api-versions.config"

import { SubOrgAdminInviteService } from "./sub-org-admin-invite.service"

@Controller()
export class SubOrgAdminInviteController {
	constructor(private readonly service: SubOrgAdminInviteService) {}

	@AllowAnonymous()
	@Implement(v1.subOrgAdminInvite.resolve)
	async resolve() {
		return implement(v1.subOrgAdminInvite.resolve).handler(async ({ input }) => {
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
	@Implement(v1.subOrgAdminInvite.accept)
	async accept() {
		return implement(v1.subOrgAdminInvite.accept).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.accept(input))
		})
	}

	@AllowAnonymous()
	@Implement(v1.subOrgAdminInvite.completeSignup)
	async completeSignup() {
		return implement(v1.subOrgAdminInvite.completeSignup).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.completeSignup(input))
		})
	}
}

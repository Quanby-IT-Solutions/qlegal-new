import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"

import { PushService } from "./push.service"

function requireUserId(session: UserSession): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

/**
 * Push device registration (BEN-2).
 *
 * Authenticated on purpose: the whole point is associating a token with a user, and an
 * anonymous caller has nobody to associate it with. Reachable from the native app because
 * of BEN-1's bearer plugin.
 */
@Controller()
export class PushController {
	constructor(private readonly service: PushService) {}

	@Implement(v1.push.register)
	async register(@Session() session: UserSession) {
		return implement(v1.push.register).handler(async ({ input }) => {
			return this.service.register(requireUserId(session), input)
		})
	}

	@Implement(v1.push.deregister)
	async deregister(@Session() session: UserSession) {
		return implement(v1.push.deregister).handler(async ({ input }) => {
			return this.service.deregister(requireUserId(session), input)
		})
	}
}

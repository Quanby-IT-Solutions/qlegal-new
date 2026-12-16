import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"

import { AuthAppleService } from "./auth-apple.service"

/** Acts only on the caller's own Apple-linked account: no input names a user. */
@Controller()
export class AuthAppleController {
	constructor(private readonly service: AuthAppleService) {}

	@Implement(v1.authApple.storeAuthorization)
	async storeAuthorization(@Session() session: UserSession) {
		return implement(v1.authApple.storeAuthorization).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			await this.service.storeAuthorization(userId, input.authorizationCode)
		})
	}
}

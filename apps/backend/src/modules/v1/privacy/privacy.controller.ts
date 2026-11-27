import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"

import { PrivacyService } from "./privacy.service"

function requireUserId(session: UserSession): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

/**
 * Data-subject requests from the mobile app (RA 10173).
 *
 * Acts only on the caller's own account: no input names a user, so the route cannot be
 * pointed at somebody else. Staff deletions stay on `/admin/users/soft-delete`.
 */
@Controller()
export class PrivacyController {
	constructor(private readonly service: PrivacyService) {}

	@Implement(v1.privacy.requestDeletion)
	async requestDeletion(@Session() session: UserSession) {
		return implement(v1.privacy.requestDeletion).handler(async ({ input }) => {
			return this.service.requestDeletion(requireUserId(session), input)
		})
	}
}

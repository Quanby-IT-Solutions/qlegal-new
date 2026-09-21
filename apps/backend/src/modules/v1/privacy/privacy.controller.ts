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
 * Data-subject rights (BEN-3, SEC-12, FR-SET-04, RA 10173).
 *
 * Every route acts on the **caller's own** data, which is what makes these different from
 * `/admin/users/soft-delete` (a staff action performed on a user) and `/compliance/exports`
 * (an audit function). There is no user id in any input for the same reason: a route that
 * accepted one would be a route that could be pointed at somebody else.
 */
@Controller()
export class PrivacyController {
	constructor(private readonly service: PrivacyService) {}

	@Implement(v1.privacy.listConsents)
	async listConsents(@Session() session: UserSession) {
		return implement(v1.privacy.listConsents).handler(async () => {
			return this.service.listConsents(requireUserId(session))
		})
	}

	@Implement(v1.privacy.withdrawConsent)
	async withdrawConsent(@Session() session: UserSession) {
		return implement(v1.privacy.withdrawConsent).handler(async ({ input }) => {
			return this.service.withdrawConsent(requireUserId(session), input)
		})
	}

	@Implement(v1.privacy.requestCopy)
	async requestCopy(@Session() session: UserSession) {
		return implement(v1.privacy.requestCopy).handler(async ({ input }) => {
			return this.service.requestCopy(requireUserId(session), input)
		})
	}

	@Implement(v1.privacy.requestDeletion)
	async requestDeletion(@Session() session: UserSession) {
		return implement(v1.privacy.requestDeletion).handler(async ({ input }) => {
			return this.service.requestDeletion(requireUserId(session), input)
		})
	}
}

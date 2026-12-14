import { Controller, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { PaymongoChildAccountsService } from "./paymongo-child-accounts.service"

function requireUserId(session: UserSession): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

@Controller()
export class PaymongoChildAccountsController {
	constructor(private readonly service: PaymongoChildAccountsService) {}

	@Implement(v1.paymongoChildAccount.status)
	status(@Session() session: UserSession) {
		return implement(v1.paymongoChildAccount.status).handler(async () =>
			this.service.status(requireUserId(session))
		)
	}

	@Implement(v1.paymongoChildAccount.link)
	link(@Session() session: UserSession) {
		return implement(v1.paymongoChildAccount.link).handler(async ({ input }) =>
			this.service.link(requireUserId(session), input.childAccountId)
		)
	}

	@Implement(v1.paymongoChildAccount.reverify)
	reverify(@Session() session: UserSession) {
		return implement(v1.paymongoChildAccount.reverify).handler(async () =>
			this.service.reverify(requireUserId(session))
		)
	}

	@Implement(v1.paymongoChildAccount.unlink)
	unlink(@Session() session: UserSession) {
		return implement(v1.paymongoChildAccount.unlink).handler(async () =>
			this.service.unlink(requireUserId(session))
		)
	}

	@Implement(v1.paymongoChildAccount.adminChildren)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("admin", "super_admin")
	adminChildren() {
		return implement(v1.paymongoChildAccount.adminChildren).handler(async ({ input }) =>
			this.service.adminListChildren(input?.searchTerm)
		)
	}

	@Implement(v1.paymongoChildAccount.adminLinks)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("admin", "super_admin")
	adminLinks() {
		return implement(v1.paymongoChildAccount.adminLinks).handler(async () =>
			this.service.adminListLinks()
		)
	}

	@Implement(v1.paymongoChildAccount.adminSetLink)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("admin", "super_admin")
	adminSetLink(@Session() session: UserSession) {
		return implement(v1.paymongoChildAccount.adminSetLink).handler(async ({ input }) =>
			this.service.adminSetLink(requireUserId(session), input.enpUserId, input.childAccountId)
		)
	}

	@Implement(v1.paymongoChildAccount.adminClearLink)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("admin", "super_admin")
	adminClearLink() {
		return implement(v1.paymongoChildAccount.adminClearLink).handler(async ({ input }) =>
			this.service.adminClearLink(input.enpUserId)
		)
	}

	@Implement(v1.paymongoChildAccount.adminReverify)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("admin", "super_admin")
	adminReverify() {
		return implement(v1.paymongoChildAccount.adminReverify).handler(async ({ input }) =>
			this.service.adminReverify(input.enpUserId)
		)
	}
}

import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"

import { EsnappedAccountsService } from "./esnapped-accounts.service"

function requireUserId(session: UserSession): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

@Controller()
export class EsnappedAccountsController {
	constructor(private readonly service: EsnappedAccountsService) {}

	@Implement(v1.esnappedAccount.status)
	status(@Session() session: UserSession) {
		return implement(v1.esnappedAccount.status).handler(async () =>
			this.service.status(requireUserId(session))
		)
	}

	@Implement(v1.esnappedAccount.connect)
	connect(@Session() session: UserSession) {
		return implement(v1.esnappedAccount.connect).handler(async ({ input }) =>
			this.service.connect(requireUserId(session), input)
		)
	}

	@Implement(v1.esnappedAccount.reverify)
	reverify(@Session() session: UserSession) {
		return implement(v1.esnappedAccount.reverify).handler(async () =>
			this.service.reverify(requireUserId(session))
		)
	}

	@Implement(v1.esnappedAccount.disconnect)
	disconnect(@Session() session: UserSession) {
		return implement(v1.esnappedAccount.disconnect).handler(async () =>
			this.service.disconnect(requireUserId(session))
		)
	}
}

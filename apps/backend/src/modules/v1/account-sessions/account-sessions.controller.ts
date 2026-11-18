import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { AccountSessionsService } from "./account-sessions.service"

/** The caller only: user id and current session id come from the authenticated session. */
export function resolveAccountCaller(
	session: UserSession,
	context: unknown,
	req: Request
): { userId: string; sessionId: string; role: string | null } {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	const qlegal =
		(context as { qlegal: QlegalSessionContext | null }).qlegal ?? req.qlegalSessionContext ?? null
	if (qlegal?.userId && qlegal.userId !== userId) {
		throw new ORPCError("FORBIDDEN", {
			message: "Session context does not match authenticated user",
		})
	}
	const sessionId = session.session?.id ?? qlegal?.sessionId
	if (!sessionId) throw new ORPCError("UNAUTHORIZED", { message: "Session required" })
	return { userId, sessionId, role: qlegal?.role ?? null }
}

@Controller()
export class AccountSessionsController {
	constructor(private readonly service: AccountSessionsService) {}

	@Implement(v1.accountSessions.list)
	async list(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.accountSessions.list).handler(async ({ context }) =>
			this.service.list(resolveAccountCaller(session, context, req))
		)
	}

	@Implement(v1.accountSessions.revoke)
	async revoke(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.accountSessions.revoke).handler(async ({ input, context }) =>
			this.service.revoke(resolveAccountCaller(session, context, req), input.sessionId)
		)
	}

	@Implement(v1.accountSessions.revokeOthers)
	async revokeOthers(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.accountSessions.revokeOthers).handler(async ({ context }) =>
			this.service.revokeOthers(resolveAccountCaller(session, context, req))
		)
	}
}

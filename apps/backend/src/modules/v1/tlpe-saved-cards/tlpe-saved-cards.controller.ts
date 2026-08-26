import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { TlpeSavedCardsService } from "./tlpe-saved-cards.service"

function resolveQlegalAuth(
	context: unknown,
	session: UserSession,
	req: Request
): QlegalSessionContext {
	const qlegal =
		(context as { qlegal: QlegalSessionContext | null }).qlegal ?? req.qlegalSessionContext ?? null
	const sessionUserId = session.user?.id ?? null

	if (qlegal?.userId) {
		if (sessionUserId && sessionUserId !== qlegal.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Session context does not match authenticated user",
			})
		}
		return qlegal
	}

	if (!sessionUserId) {
		throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	}

	return {
		userId: sessionUserId,
		sessionId: "unknown",
		role: "none",
		subOrgIds: [],
		complianceAuditAccess: false,
	}
}

@Controller()
export class TlpeSavedCardsController {
	constructor(private readonly service: TlpeSavedCardsService) {}

	@Implement(v1.tlpeSavedCards.list)
	async list(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tlpeSavedCards.list).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.list(ctx))
		})
	}

	@Implement(v1.tlpeSavedCards.startRegistration)
	async startRegistration(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tlpeSavedCards.startRegistration).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.startRegistration(ctx))
		})
	}

	@Implement(v1.tlpeSavedCards.delete)
	async delete(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tlpeSavedCards.delete).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.delete(ctx, String(input.id)))
		})
	}

	@Implement(v1.tlpeSavedCards.setDefault)
	async setDefault(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tlpeSavedCards.setDefault).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.setDefault(ctx, String(input.id)))
		})
	}
}

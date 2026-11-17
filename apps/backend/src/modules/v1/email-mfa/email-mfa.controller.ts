import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { getClientIp } from "@/common/http/client-ip"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { EmailMfaService } from "./email-mfa.service"

function resolveEmailMfaSession(
	session: UserSession,
	context: unknown,
	req: Request
): { userId: string; sessionId: string } {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

	const qlegal =
		(context as { qlegal: QlegalSessionContext | null }).qlegal ?? req.qlegalSessionContext ?? null

	// Prefer hydrated app session context; fall back to Better Auth session id when
	// SessionContextService could not build qlegal (e.g. transient DB lookup failure).
	const sessionId = qlegal?.sessionId ?? session.session?.id
	if (!sessionId) throw new ORPCError("UNAUTHORIZED", { message: "Session required" })

	if (qlegal?.userId && qlegal.userId !== userId) {
		throw new ORPCError("FORBIDDEN", {
			message: "Session context does not match authenticated user",
		})
	}

	return { userId, sessionId }
}

@Controller()
export class EmailMfaController {
	constructor(private readonly service: EmailMfaService) {}

	@Implement(v1.emailMfa.status)
	async status(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.emailMfa.status).handler(async ({ context }) => {
			const { userId, sessionId } = resolveEmailMfaSession(session, context, req)
			return this.service.getStatus({ userId, sessionId })
		})
	}

	@Implement(v1.emailMfa.requestOtp)
	async requestOtp(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.emailMfa.requestOtp).handler(async ({ input, context }) => {
			const { userId, sessionId } = resolveEmailMfaSession(session, context, req)
			return this.service.requestOtp({
				userId,
				sessionId,
				requestIp: getClientIp(req),
				resend: input?.resend === true,
			})
		})
	}

	@Implement(v1.emailMfa.verifyOtp)
	async verifyOtp(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.emailMfa.verifyOtp).handler(async ({ input, context }) => {
			const { userId, sessionId } = resolveEmailMfaSession(session, context, req)
			return this.service.verifyOtp({ userId, sessionId, otp: input.otp })
		})
	}

	@Implement(v1.emailMfa.requestStepUpOtp)
	async requestStepUpOtp(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.emailMfa.requestStepUpOtp).handler(async ({ input, context }) => {
			const { userId, sessionId } = resolveEmailMfaSession(session, context, req)
			return this.service.requestStepUpOtp({
				userId,
				sessionId,
				requestIp: getClientIp(req),
				resend: input?.resend === true,
			})
		})
	}

	@Implement(v1.emailMfa.verifyStepUpOtp)
	async verifyStepUpOtp(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.emailMfa.verifyStepUpOtp).handler(async ({ input, context }) => {
			const { userId, sessionId } = resolveEmailMfaSession(session, context, req)
			return this.service.verifyStepUpOtp({ userId, sessionId, otp: input.otp })
		})
	}

	@Implement(v1.emailMfa.getPreference)
	async getPreference(@Session() session: UserSession) {
		return implement(v1.emailMfa.getPreference).handler(async () => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.getPreference(userId)
		})
	}

	@Implement(v1.emailMfa.setPreference)
	async setPreference(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.emailMfa.setPreference).handler(async ({ input, context }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			const qlegal =
				(context as { qlegal: QlegalSessionContext | null }).qlegal ??
				req.qlegalSessionContext ??
				null
			return this.service.setPreference({
				userId,
				enabled: input.enabled,
				// T-008 §4A.2: step-up for turning two-step verification off.
				role: qlegal?.role ?? null,
				sessionId: qlegal?.sessionId ?? session.session?.id ?? null,
			})
		})
	}
}

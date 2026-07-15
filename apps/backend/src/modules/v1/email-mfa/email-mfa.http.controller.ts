import { Controller, ForbiddenException, Post, Req } from "@nestjs/common"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { EmailMfaService } from "./email-mfa.service"

@Controller({ path: "email/mfa", version: "1" })
export class EmailMfaHttpController {
	constructor(private readonly service: EmailMfaService) {}

	@Post("admin-session/verify")
	async verifyAdminSession(@Req() req: Request, @Session() session: UserSession) {
		const userId = session.user?.id
		const sessionId = req.qlegalSessionContext?.sessionId ?? session.session?.id
		if (!userId || !sessionId) {
			throw new ForbiddenException("Sign in required")
		}

		return this.service.markAdminSessionVerified({ userId, sessionId })
	}
}

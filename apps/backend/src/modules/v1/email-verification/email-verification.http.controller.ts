import { Body, Controller, Get, Post, Query, Req } from "@nestjs/common"
import { OptionalAuth } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { getClientIp } from "@/common/http/client-ip"

import { EmailVerificationService } from "./email-verification.service"

/**
 * Plain NestJS HTTP controller for email verification endpoints.
 *
 * This exists as a compatibility layer so the web app can call
 * `/api/v1/email/verification/*` even if oRPC route registration is not active.
 */
@Controller({ path: "email/verification", version: "1" })
export class EmailVerificationHttpController {
	constructor(private readonly service: EmailVerificationService) {}

	@OptionalAuth()
	@Get("status")
	async status(@Req() req: Request, @Query("email") email?: string) {
		return this.service.getStatus({
			userId: req.qlegalSessionContext?.userId ?? null,
			email,
		})
	}

	@OptionalAuth()
	@Post("request")
	async requestOtp(@Req() req: Request, @Body() body: { email?: string }) {
		return this.service.requestOtp({
			userId: req.qlegalSessionContext?.userId ?? null,
			email: body?.email,
			requestIp: getClientIp(req),
		})
	}

	@OptionalAuth()
	@Post("verify")
	async verifyOtp(@Req() req: Request, @Body() body: { otp?: string; email?: string }) {
		return this.service.verifyOtp({
			userId: req.qlegalSessionContext?.userId ?? null,
			email: body?.email,
			otp: String(body?.otp ?? ""),
		})
	}
}

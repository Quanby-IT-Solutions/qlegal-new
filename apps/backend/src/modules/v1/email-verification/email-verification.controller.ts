import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { OptionalAuth } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { getClientIp } from "@/common/http/client-ip"
import { v1 } from "@/config/api-versions.config"

import { EmailVerificationService } from "./email-verification.service"

@Controller()
export class EmailVerificationController {
	constructor(private readonly service: EmailVerificationService) {}

	@OptionalAuth()
	@Implement(v1.emailVerification.status)
	async status(@Req() req: Request) {
		return implement(v1.emailVerification.status).handler(async ({ input }) => {
			return this.service.getStatus({
				userId: req.qlegalSessionContext?.userId ?? null,
				email: input?.email,
			})
		})
	}

	@OptionalAuth()
	@Implement(v1.emailVerification.requestOtp)
	async requestOtp(@Req() req: Request) {
		return implement(v1.emailVerification.requestOtp).handler(async ({ input }) => {
			return this.service.requestOtp({
				userId: req.qlegalSessionContext?.userId ?? null,
				email: input?.email,
				requestIp: getClientIp(req),
			})
		})
	}

	@OptionalAuth()
	@Implement(v1.emailVerification.verifyOtp)
	async verifyOtp(@Req() req: Request) {
		return implement(v1.emailVerification.verifyOtp).handler(async ({ input }) => {
			return this.service.verifyOtp({
				userId: req.qlegalSessionContext?.userId ?? null,
				email: input.email,
				otp: input.otp,
			})
		})
	}
}

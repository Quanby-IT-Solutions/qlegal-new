import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common"
import type { Request } from "express"

import { getClientIp } from "@/common/http/client-ip"
import { rethrowOrpcAsHttpException } from "@/common/orpc/http-exception-to-orpc"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { env } from "@/config/env.config"

/** Check the shared verification limit before interceptors can write uploaded files. */
@Injectable()
export class VerifyDocumentRateLimitGuard implements CanActivate {
	constructor(private readonly rateLimit: SlidingWindowRateLimitService) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const req = context.switchToHttp().getRequest<Request>()
		try {
			await this.rateLimit.check(`verify-document:${getClientIp(req)}`, {
				limit: env.VERIFY_DOCUMENT_RATE_LIMIT_PER_IP,
				windowMs: 60_000,
				message: "Too many verification requests from this address. Try again in a minute.",
			})
		} catch (error) {
			rethrowOrpcAsHttpException(error)
		}
		return true
	}
}

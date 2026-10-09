import { BadRequestException, Body, Controller, Post, Req } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { getClientIp } from "@/common/http/client-ip"

import { AccountRegistrationService } from "./account-registration.service"

/**
 * BEN-6 — the one route Annex A screen 5 needs.
 *
 * **Anonymous by necessity, not by oversight.** The caller has no account yet; that is the
 * whole point of the screen. Better Auth's limiter guards the routes this delegates to
 * (`packages/auth/src/config.ts`), and the plugin creates nothing until an OTP is verified —
 * so the most an unauthenticated caller achieves here is to have a code emailed to an
 * address, five times a minute.
 */
@Controller({ path: "onboarding", version: "1" })
export class AccountRegistrationHttpController {
	constructor(private readonly service: AccountRegistrationService) {}

	@Post("registration")
	@AllowAnonymous()
	async beginRegistration(@Body() body: { email?: string }, @Req() req: Request) {
		const email = body?.email?.trim()
		// Shape only. **Deliverability is not validated here** — ONB-5's own validation is
		// permissive by design because the server is authoritative, and the authoritative
		// answer to "is this a real inbox" is whether the code arrives in it.
		if (!email || !email.includes("@")) {
			throw new BadRequestException("A valid email address is required.")
		}
		return this.service.beginRegistration({ email, requestIp: getClientIp(req) })
	}
}

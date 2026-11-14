import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"
import { env } from "@/config/env.config"

import { LocationVerificationService } from "./location-verification.service"

function readQlegal(context: unknown): QlegalSessionContext | null {
	return (context as { qlegal: QlegalSessionContext | null }).qlegal
}

function requireAuthSession(session: UserSession): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

function resolveQlegalContext(
	context: unknown,
	session: UserSession,
	req?: Request
): QlegalSessionContext {
	const qlegal = readQlegal(context) ?? req?.qlegalSessionContext ?? null
	if (!qlegal?.userId) {
		return {
			userId: session.user!.id,
			sessionId: "unknown",
			role: "none",
			subOrgIds: [],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		}
	}
	if (qlegal.userId !== session.user!.id) {
		throw new ORPCError("FORBIDDEN", {
			message: "Session context does not match authenticated user",
		})
	}
	return qlegal
}

@Controller()
export class LocationVerificationController {
	constructor(
		private readonly service: LocationVerificationService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	@Implement(v1.session.locationVerification.verifyLocation)
	async verifyLocation(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.session.locationVerification.verifyLocation).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.verifyLocation(qlegal, req, input)
			}
		)
	}

	@Implement(v1.session.locationVerification.verifyUploadLocation)
	async verifyUploadLocation(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.session.locationVerification.verifyUploadLocation).handler(
			async ({ input, context }) => {
				const userId = requireAuthSession(session)
				// Partner delegation must never mint upload location records (it would let a partner
				// assert arbitrary coordinates). The route is also outside DELEGATED_ROUTES; this is
				// defence in depth.
				if (req.partnerDelegation) {
					throw new ORPCError("FORBIDDEN", { message: "Not available to partner integrations" })
				}
				// Each call can reach the geocoder and the VPN reputation providers, so cap it per user.
				await this.rateLimit.check(`upload-location-verify:${userId}`, {
					limit: env.SESSION_UPLOAD_LOCATION_VERIFY_RATE_LIMIT_MAX,
					windowMs: env.SESSION_UPLOAD_LOCATION_VERIFY_RATE_LIMIT_WINDOW_MS,
					message: "Too many location checks. Please wait a moment and try again.",
				})
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.verifyUploadLocation(qlegal, req, input)
			}
		)
	}

	@Implement(v1.session.locationVerification.checkVpn)
	async checkVpn(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.session.locationVerification.checkVpn).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.checkVpn(qlegal, req, input)
			}
		)
	}

	@Implement(v1.session.locationVerification.disputeVpnBlock)
	async disputeVpnBlock(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.session.locationVerification.disputeVpnBlock).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.disputeVpnBlock(qlegal, input)
			}
		)
	}

	@Implement(v1.session.locationVerification.getLobbyStatus)
	async getLobbyStatus(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.session.locationVerification.getLobbyStatus).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.getLobbyStatus(qlegal, input.appointmentId)
			}
		)
	}
}

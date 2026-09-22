import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { SessionPresenceService } from "./session-presence.service"

function readQlegal(context: unknown): QlegalSessionContext | null {
	return (context as { qlegal: QlegalSessionContext | null }).qlegal
}

function requireAuthSession(session: UserSession): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

function resolveQlegalContext(context: unknown, session: UserSession): QlegalSessionContext {
	const qlegal = readQlegal(context)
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
export class SessionPresenceController {
	constructor(private readonly service: SessionPresenceService) {}

	@Implement(v1.session.presence.captureEnpAnchor)
	async captureEnpAnchor(@Session() session: UserSession) {
		return implement(v1.session.presence.captureEnpAnchor).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.captureEnpAnchor(qlegal, input)
		})
	}

	@Implement(v1.session.presence.getEnpAnchorStatus)
	async getEnpAnchorStatus(@Session() session: UserSession) {
		return implement(v1.session.presence.getEnpAnchorStatus).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.getEnpAnchorStatus(qlegal, input.appointmentId)
		})
	}

	@Implement(v1.session.presence.capturePresence)
	async capturePresence(@Session() session: UserSession) {
		return implement(v1.session.presence.capturePresence).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.capturePresence(qlegal, input)
		})
	}

	@Implement(v1.session.presence.getPresenceStatus)
	async getPresenceStatus(@Session() session: UserSession) {
		return implement(v1.session.presence.getPresenceStatus).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.getPresenceStatus(qlegal, input.appointmentId)
		})
	}
}

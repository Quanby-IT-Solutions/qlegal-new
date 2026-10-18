import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { NotificationReadStateService } from "./notification-read-state.service"

function resolveQlegalContext(context: unknown, session: UserSession): QlegalSessionContext {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	const qlegal = (context as { qlegal: QlegalSessionContext | null }).qlegal
	if (!qlegal?.userId) {
		return {
			userId,
			sessionId: "unknown",
			role: "none",
			subOrgIds: [],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		}
	}
	if (qlegal.userId !== userId) {
		throw new ORPCError("FORBIDDEN", {
			message: "Session context does not match authenticated user",
		})
	}
	return qlegal
}

@Controller()
export class NotificationReadStateController {
	constructor(private readonly service: NotificationReadStateService) {}

	@Implement(v1.notificationReadState.getMine)
	async getMine(@Session() session: UserSession) {
		return implement(v1.notificationReadState.getMine).handler(async ({ context }) => {
			return this.service.getMine(resolveQlegalContext(context, session))
		})
	}

	@Implement(v1.notificationReadState.markAllRead)
	async markAllRead(@Session() session: UserSession) {
		return implement(v1.notificationReadState.markAllRead).handler(async ({ context }) => {
			return this.service.markAllRead(resolveQlegalContext(context, session))
		})
	}

	@Implement(v1.notificationReadState.markRead)
	async markRead(@Session() session: UserSession) {
		return implement(v1.notificationReadState.markRead).handler(async ({ input, context }) => {
			return this.service.markRead(resolveQlegalContext(context, session), input)
		})
	}
}

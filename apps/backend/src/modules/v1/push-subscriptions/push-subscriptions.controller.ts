import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"

import { PushSubscriptionsService } from "./push-subscriptions.service"

function requireUserId(session: UserSession): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

@Controller()
export class PushSubscriptionsController {
	constructor(private readonly service: PushSubscriptionsService) {}

	@Implement(v1.pushSubscription.subscribe)
	subscribe(@Session() session: UserSession) {
		return implement(v1.pushSubscription.subscribe).handler(async ({ input }) =>
			this.service.subscribe(requireUserId(session), input)
		)
	}

	@Implement(v1.pushSubscription.unsubscribe)
	unsubscribe(@Session() session: UserSession) {
		return implement(v1.pushSubscription.unsubscribe).handler(async ({ input }) =>
			this.service.unsubscribe(requireUserId(session), input.endpoint)
		)
	}
}

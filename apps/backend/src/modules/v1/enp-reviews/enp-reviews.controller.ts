import { Controller, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { v1 } from "@/config/api-versions.config"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import { EnpReviewsService } from "./enp-reviews.service"

function requireUserId(session: UserSession): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

@Controller()
@UseGuards(QlegalSessionGuard)
export class EnpReviewsController {
	constructor(private readonly service: EnpReviewsService) {}

	@Implement(v1.enpReviews.submit)
	async submit(@Session() session: UserSession) {
		return implement(v1.enpReviews.submit).handler(async ({ input }) => {
			const userId = requireUserId(session)
			return runOrpcHandler(() => this.service.submit(userId, input))
		})
	}

	@Implement(v1.enpReviews.getMine)
	async getMine(@Session() session: UserSession) {
		return implement(v1.enpReviews.getMine).handler(async ({ input }) => {
			const userId = requireUserId(session)
			return runOrpcHandler(() => this.service.getMine(userId, input.appointmentId))
		})
	}

	@Implement(v1.enpReviews.listMyPending)
	async listMyPending(@Session() session: UserSession) {
		return implement(v1.enpReviews.listMyPending).handler(async () => {
			const userId = requireUserId(session)
			return runOrpcHandler(() => this.service.listMyPending(userId))
		})
	}

	@Implement(v1.enpReviews.listForEnp)
	async listForEnp(@Session() session: UserSession) {
		return implement(v1.enpReviews.listForEnp).handler(async ({ input }) => {
			requireUserId(session)
			return runOrpcHandler(() => this.service.listForEnp(input))
		})
	}
}

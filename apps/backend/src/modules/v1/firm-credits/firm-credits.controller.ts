import { Controller, Req, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { FirmCreditsService } from "./firm-credits.service"

function resolveQlegalAuth(
	context: unknown,
	session: UserSession,
	req: Request
): QlegalSessionContext {
	const qlegal =
		(context as { qlegal: QlegalSessionContext | null }).qlegal ?? req.qlegalSessionContext ?? null
	const sessionUserId = session.user?.id ?? null

	if (qlegal?.userId) {
		if (sessionUserId && sessionUserId !== qlegal.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Session context does not match authenticated user",
			})
		}
		return qlegal
	}

	if (!sessionUserId) {
		throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	}

	return {
		userId: sessionUserId,
		sessionId: "unknown",
		role: "none",
		subOrgIds: [],
		complianceAuditAccess: false,
	}
}

@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("sub_org_admin", "admin", "super_admin")
export class FirmCreditsController {
	constructor(private readonly service: FirmCreditsService) {}

	@Implement(v1.firmCredits.getMine)
	async getMine(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.firmCredits.getMine).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.getMine(ctx))
		})
	}

	@Implement(v1.firmCredits.listMyLedger)
	async listMyLedger(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.firmCredits.listMyLedger).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listMyLedger(ctx, input))
		})
	}

	@Implement(v1.firmCredits.requestTopUp)
	async requestTopUp(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.firmCredits.requestTopUp).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.requestTopUp(ctx, input))
		})
	}

	@Implement(v1.firmCredits.listMyTopUpRequests)
	async listMyTopUpRequests(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.firmCredits.listMyTopUpRequests).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listMyTopUpRequests(ctx, input))
		})
	}

	@Implement(v1.firmCredits.getTopUpPaymentStatus)
	async getTopUpPaymentStatus(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.firmCredits.getTopUpPaymentStatus).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.getTopUpPaymentStatus(ctx, input))
		})
	}

	@Implement(v1.firmCredits.listTopUpPaymentBrands)
	async listTopUpPaymentBrands(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.firmCredits.listTopUpPaymentBrands).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listTopUpPaymentBrands(ctx, input))
		})
	}

	@Implement(v1.firmCredits.startTopUpCheckout)
	async startTopUpCheckout(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.firmCredits.startTopUpCheckout).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.startTopUpCheckout(ctx, input))
		})
	}

	@Implement(v1.firmCredits.submitTopUpPayment)
	async submitTopUpPayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.firmCredits.submitTopUpPayment).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.submitTopUpPayment(ctx, input))
		})
	}

	@Implement(v1.firmCredits.cancelTopUpRequest)
	async cancelTopUpRequest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.firmCredits.cancelTopUpRequest).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.cancelTopUpRequest(ctx, input))
		})
	}
}

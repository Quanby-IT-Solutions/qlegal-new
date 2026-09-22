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

import { SubOrgTokensService } from "./sub-org-tokens.service"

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
		activeContext: "personal" as const,
		activeSubOrgId: null,
		availableContexts: { personal: true, firm: null },
	}
}

@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
export class SubOrgTokensController {
	constructor(private readonly service: SubOrgTokensService) {}

	@Roles("super_admin")
	@Implement(v1.subOrgTokens.listAllocations)
	async listAllocations() {
		return implement(v1.subOrgTokens.listAllocations).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.listAllocations(input))
		})
	}

	@Roles("super_admin")
	@Implement(v1.subOrgTokens.approveAllocation)
	async approveAllocation(@Session() session: UserSession) {
		return implement(v1.subOrgTokens.approveAllocation).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.approveAllocation(input, actorId))
		})
	}

	@Roles("super_admin")
	@Implement(v1.subOrgTokens.rejectAllocation)
	async rejectAllocation(@Session() session: UserSession) {
		return implement(v1.subOrgTokens.rejectAllocation).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.rejectAllocation(input, actorId))
		})
	}

	@Roles("super_admin")
	@Implement(v1.subOrgTokens.creditSubOrgTokens)
	async creditSubOrgTokens(@Session() session: UserSession) {
		return implement(v1.subOrgTokens.creditSubOrgTokens).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.creditSubOrgTokens(input, actorId))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.subOrgTokens.getPool)
	async getPool(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.subOrgTokens.getPool).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.getPool(ctx))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.subOrgTokens.createAllocation)
	async createAllocation(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.subOrgTokens.createAllocation).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.createAllocation(ctx, input))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.subOrgTokens.listRestockPaymentBrands)
	async listRestockPaymentBrands(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.subOrgTokens.listRestockPaymentBrands).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listRestockPaymentBrands(ctx))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.subOrgTokens.createRestockPurchase)
	async createRestockPurchase(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.subOrgTokens.createRestockPurchase).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.createRestockPurchase(ctx, input))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.subOrgTokens.getRestockPurchaseStatus)
	async getRestockPurchaseStatus(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.subOrgTokens.getRestockPurchaseStatus).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return runOrpcHandler(() =>
					this.service.getRestockPurchaseStatus(ctx, input.paymentIntentId, {
						syncFromRemote: input.syncFromRemote,
						tlpeTransactionId: input.tlpeTransactionId,
					})
				)
			}
		)
	}

	@Roles("sub_org_admin")
	@Implement(v1.subOrgTokens.listGrantQueue)
	async listGrantQueue(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.subOrgTokens.listGrantQueue).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listGrantQueue(ctx))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.subOrgTokens.listMembers)
	async listMembers(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.subOrgTokens.listMembers).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listMembers(ctx))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.subOrgTokens.approveGrant)
	async approveGrant(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.subOrgTokens.approveGrant).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.approveGrant(ctx, input))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.subOrgTokens.rejectGrant)
	async rejectGrant(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.subOrgTokens.rejectGrant).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.rejectGrant(ctx, input))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.subOrgTokens.directGrant)
	async directGrant(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.subOrgTokens.directGrant).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.directGrant(ctx, input))
		})
	}

	@Implement(v1.subOrgTokens.createEnpGrantRequest)
	async createEnpGrantRequest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.subOrgTokens.createEnpGrantRequest).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.createEnpGrantRequest(ctx, input))
		})
	}

	@Implement(v1.subOrgTokens.listMyEnpGrantRequests)
	async listMyEnpGrantRequests(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.subOrgTokens.listMyEnpGrantRequests).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listMyEnpGrantRequests(ctx))
		})
	}
}

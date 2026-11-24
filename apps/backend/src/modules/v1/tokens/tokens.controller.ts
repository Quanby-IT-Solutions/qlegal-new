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

import { ExternalTokenPurchaseService } from "./external-token-purchase.service"
import { TokensService } from "./tokens.service"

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
export class TokensController {
	constructor(
		private readonly service: TokensService,
		private readonly externalPurchases: ExternalTokenPurchaseService
	) {}

	@Implement(v1.tokens.get)
	async get(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.get).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.getBalance(ctx))
		})
	}

	@Implement(v1.tokens.listLedger)
	async listLedger(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.listLedger).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listLedger(ctx, input))
		})
	}

	@Implement(v1.tokens.applyToQuote)
	async applyToQuote(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.applyToQuote).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() =>
				this.service.applyToQuote(ctx, { appointmentId: input.appointmentId })
			)
		})
	}

	@Implement(v1.tokens.removeFromQuote)
	async removeFromQuote(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.removeFromQuote).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() =>
				this.service.removeFromQuote(ctx, { appointmentId: input.appointmentId })
			)
		})
	}

	@Implement(v1.tokens.listPaymentBrands)
	async listPaymentBrands(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.listPaymentBrands).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listPaymentBrands(ctx))
		})
	}

	@Implement(v1.tokens.purchase)
	async purchase(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.purchase).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.createPurchase(ctx, input))
		})
	}

	@Implement(v1.tokens.getPurchaseStatus)
	async getPurchaseStatus(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.getPurchaseStatus).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() =>
				this.service.getPurchaseStatus(ctx, input.paymentIntentId, {
					syncFromRemote: input.syncFromRemote,
					tlpeTransactionId: input.tlpeTransactionId,
				})
			)
		})
	}

	@Implement(v1.tokens.getOpenExternalPurchase)
	async getOpenExternalPurchase(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.getOpenExternalPurchase).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.externalPurchases.getOpen(ctx))
		})
	}

	@Implement(v1.tokens.submitExternalPurchaseProof)
	async submitExternalPurchaseProof(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.submitExternalPurchaseProof).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.externalPurchases.submitProof(ctx, input))
		})
	}

	@Implement(v1.tokens.cancelExternalPurchase)
	async cancelExternalPurchase(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.cancelExternalPurchase).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.externalPurchases.cancel(ctx, input.paymentIntentId))
		})
	}

	@Implement(v1.tokens.getExternalPurchaseProofUrl)
	async getExternalPurchaseProofUrl(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.getExternalPurchaseProofUrl).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.externalPurchases.getProofUrl(ctx, input.paymentIntentId))
		})
	}

	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin", "accounting")
	@Implement(v1.tokens.adminListExternalPurchases)
	async adminListExternalPurchases() {
		return implement(v1.tokens.adminListExternalPurchases).handler(async ({ input }) => {
			return runOrpcHandler(() => this.externalPurchases.adminList(input))
		})
	}

	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin", "accounting")
	@Implement(v1.tokens.adminConfirmExternalPurchase)
	async adminConfirmExternalPurchase(@Session() session: UserSession) {
		return implement(v1.tokens.adminConfirmExternalPurchase).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() =>
				this.externalPurchases.adminConfirm(input.paymentIntentId, actorId, input.amountReceivedPhp)
			)
		})
	}

	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin", "accounting")
	@Implement(v1.tokens.adminRejectExternalPurchase)
	async adminRejectExternalPurchase(@Session() session: UserSession) {
		return implement(v1.tokens.adminRejectExternalPurchase).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() =>
				this.externalPurchases.adminReject(input.paymentIntentId, input.reason, actorId)
			)
		})
	}

	@Implement(v1.tokens.getSessionChargePreview)
	async getSessionChargePreview(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.getSessionChargePreview).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.getSessionChargePreview(ctx, input.appointmentId))
		})
	}

	@Implement(v1.tokens.getDocumentReviewTokenEstimate)
	async getDocumentReviewTokenEstimate(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.getDocumentReviewTokenEstimate).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return runOrpcHandler(() =>
					this.service.getDocumentReviewTokenEstimate(ctx, input.reviewRequestId)
				)
			}
		)
	}
}

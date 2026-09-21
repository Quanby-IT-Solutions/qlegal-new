import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { qlegalSessionFallback } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { WalletTopUpService } from "./wallet-topup.service"
import { WalletService } from "./wallet.service"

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

	return qlegalSessionFallback({
		userId: sessionUserId,
		sessionId: "unknown",
		role: "none",
		subOrgIds: [],
		complianceAuditAccess: false,
	activeContext: "personal" as const,
	activeSubOrgId: null,
	availableContexts: { personal: true, firm: null },
	})
}

@Controller()
export class WalletController {
	constructor(
		private readonly service: WalletService,
		private readonly topUp: WalletTopUpService
	) {}

	@Implement(v1.wallet.get)
	async get(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.wallet.get).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.getWallet(ctx))
		})
	}

	@Implement(v1.wallet.listLedger)
	async listLedger(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.wallet.listLedger).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listLedger(ctx, input))
		})
	}

	@Implement(v1.wallet.getEnpEarnings)
	async getEnpEarnings(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.wallet.getEnpEarnings).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.getEnpEarnings(ctx))
		})
	}

	@Implement(v1.wallet.listEnpEarningsLedger)
	async listEnpEarningsLedger(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.wallet.listEnpEarningsLedger).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listEnpEarningsLedger(ctx, input))
		})
	}

	@Implement(v1.wallet.applyToQuote)
	async applyToQuote(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.wallet.applyToQuote).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.applyToQuote(ctx, input))
		})
	}

	@Implement(v1.wallet.removeFromQuote)
	async removeFromQuote(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.wallet.removeFromQuote).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.removeFromQuote(ctx, input))
		})
	}

	@Implement(v1.wallet.requestRefund)
	async requestRefund(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.wallet.requestRefund).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.requestRefund(ctx, input))
		})
	}

	@Implement(v1.wallet.createCancellationFeePayment)
	async createCancellationFeePayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.wallet.createCancellationFeePayment).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.createCancellationFeePayment(ctx, input))
		})
	}

	@Implement(v1.wallet.listTopUpBrands)
	async listTopUpBrands(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.wallet.listTopUpBrands).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.topUp.listTopUpBrands(ctx))
		})
	}

	@Implement(v1.wallet.createTopUp)
	async createTopUp(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.wallet.createTopUp).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.topUp.createTopUp(ctx, input))
		})
	}

	@Implement(v1.wallet.getTopUpStatus)
	async getTopUpStatus(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.wallet.getTopUpStatus).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.topUp.getTopUpStatus(ctx, input))
		})
	}
}

import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import {
	qlegalSessionFallback,
	type QlegalSessionContext,
} from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { ClientBillingService } from "./client-billing.service"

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
	return qlegalSessionFallback({ userId: sessionUserId })
}

@Controller()
export class ClientBillingController {
	constructor(private readonly service: ClientBillingService) {}

	@Implement(v1.clientBilling.listAccounts)
	async listAccounts(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.listAccounts).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listAccounts(ctx, input))
		})
	}

	@Implement(v1.clientBilling.getAccount)
	async getAccount(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.getAccount).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.getAccount(ctx, input.accountId))
		})
	}

	@Implement(v1.clientBilling.grantAccount)
	async grantAccount(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.grantAccount).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.grantAccount(ctx, input))
		})
	}

	@Implement(v1.clientBilling.updateAccount)
	async updateAccount(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.updateAccount).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.updateAccount(ctx, input))
		})
	}

	@Implement(v1.clientBilling.listEligibleClients)
	async listEligibleClients(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.listEligibleClients).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listEligibleClients(ctx, input))
		})
	}

	@Implement(v1.clientBilling.getClientEligibility)
	async getClientEligibility(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.getClientEligibility).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.getClientEligibility(ctx, input))
		})
	}

	@Implement(v1.clientBilling.addAdjustment)
	async addAdjustment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.addAdjustment).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.addAdjustment(ctx, input))
		})
	}

	@Implement(v1.clientBilling.confirmPayment)
	async confirmPayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.confirmPayment).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.confirmPayment(ctx, input.paymentId))
		})
	}

	@Implement(v1.clientBilling.rejectPayment)
	async rejectPayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.rejectPayment).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.rejectPayment(ctx, input))
		})
	}

	@Implement(v1.clientBilling.recordManualPayment)
	async recordManualPayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.recordManualPayment).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.recordManualPayment(ctx, input))
		})
	}

	@Implement(v1.clientBilling.voidStatement)
	async voidStatement(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.voidStatement).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.voidStatement(ctx, input.statementId))
		})
	}

	@Implement(v1.clientBilling.listMyAccounts)
	async listMyAccounts(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.listMyAccounts).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listMyAccounts(ctx))
		})
	}

	@Implement(v1.clientBilling.listMyStatements)
	async listMyStatements(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.listMyStatements).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listMyStatements(ctx, input))
		})
	}

	@Implement(v1.clientBilling.getStatement)
	async getStatement(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.getStatement).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.getStatement(ctx, input.statementId))
		})
	}

	@Implement(v1.clientBilling.submitStatementPayment)
	async submitStatementPayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.submitStatementPayment).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.submitStatementPayment(ctx, input))
		})
	}

	@Implement(v1.clientBilling.getPaymentProofUrl)
	async getPaymentProofUrl(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.getPaymentProofUrl).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.getPaymentProofUrl(ctx, input.paymentId))
		})
	}
}

import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import {
	qlegalSessionFallback,
	type QlegalSessionContext,
} from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { ClientBillingService } from "./client-billing.service"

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
	const qlegal =
		(context as { qlegal: QlegalSessionContext | null }).qlegal ?? req?.qlegalSessionContext ?? null
	if (!qlegal?.userId) {
		return qlegalSessionFallback({
			userId: session.user!.id,
			sessionId: session.session?.id ?? "",
			role: "none",
		})
	}
	return qlegal
}

@Controller()
export class ClientBillingController {
	constructor(private readonly service: ClientBillingService) {}

	@Implement(v1.clientBilling.listAccounts)
	async listAccounts(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.listAccounts).handler(async ({ input, context }) => {
			requireAuthSession(session)
			return this.service.listAccounts(resolveQlegalContext(context, session, req), input)
		})
	}

	@Implement(v1.clientBilling.getAccount)
	async getAccount(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.getAccount).handler(async ({ input, context }) => {
			requireAuthSession(session)
			return this.service.getAccount(resolveQlegalContext(context, session, req), input.accountId)
		})
	}

	@Implement(v1.clientBilling.grantAccount)
	async grantAccount(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.grantAccount).handler(async ({ input, context }) => {
			requireAuthSession(session)
			return this.service.grantAccount(resolveQlegalContext(context, session, req), input)
		})
	}

	@Implement(v1.clientBilling.updateAccount)
	async updateAccount(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.updateAccount).handler(async ({ input, context }) => {
			requireAuthSession(session)
			return this.service.updateAccount(resolveQlegalContext(context, session, req), input)
		})
	}

	@Implement(v1.clientBilling.setRetainer)
	async setRetainer(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.setRetainer).handler(async ({ input, context }) => {
			requireAuthSession(session)
			return this.service.setRetainer(resolveQlegalContext(context, session, req), input)
		})
	}

	@Implement(v1.clientBilling.endRetainer)
	async endRetainer(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.endRetainer).handler(async ({ input, context }) => {
			requireAuthSession(session)
			return this.service.endRetainer(resolveQlegalContext(context, session, req), input)
		})
	}

	@Implement(v1.clientBilling.updateRetainerCoverage)
	async updateRetainerCoverage(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.updateRetainerCoverage).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				return this.service.updateRetainerCoverage(
					resolveQlegalContext(context, session, req),
					input
				)
			}
		)
	}

	@Implement(v1.clientBilling.listEligibleClients)
	async listEligibleClients(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.listEligibleClients).handler(async ({ input, context }) => {
			requireAuthSession(session)
			return this.service.listEligibleClients(resolveQlegalContext(context, session, req), input)
		})
	}

	@Implement(v1.clientBilling.getClientEligibility)
	async getClientEligibility(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.getClientEligibility).handler(async ({ input, context }) => {
			requireAuthSession(session)
			return this.service.getClientEligibility(resolveQlegalContext(context, session, req), input)
		})
	}

	@Implement(v1.clientBilling.listAvailableCompanies)
	async listAvailableCompanies(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.listAvailableCompanies).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				return this.service.listAvailableCompanies(
					resolveQlegalContext(context, session, req),
					input
				)
			}
		)
	}

	@Implement(v1.clientBilling.listMyAccounts)
	async listMyAccounts(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.listMyAccounts).handler(async ({ context }) => {
			requireAuthSession(session)
			return this.service.listMyAccounts(resolveQlegalContext(context, session, req))
		})
	}

	@Implement(v1.clientBilling.listMyStatements)
	async listMyStatements(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.listMyStatements).handler(async ({ input, context }) => {
			requireAuthSession(session)
			return this.service.listMyStatements(resolveQlegalContext(context, session, req), input)
		})
	}

	@Implement(v1.clientBilling.getStatement)
	async getStatement(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.clientBilling.getStatement).handler(async ({ input, context }) => {
			requireAuthSession(session)
			return this.service.getStatement(
				resolveQlegalContext(context, session, req),
				input.statementId
			)
		})
	}
}

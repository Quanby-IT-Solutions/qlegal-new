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

import { NotarioBillingService } from "./notario-billing.service"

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
export class NotarioBillingController {
	constructor(private readonly billing: NotarioBillingService) {}

	@Implement(v1.notarioBilling.listMyInvoices)
	async listMyInvoices(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarioBilling.listMyInvoices).handler(async ({ input, context }) => {
			requireAuthSession(session)
			return this.billing.listMyInvoices(resolveQlegalContext(context, session, req), input)
		})
	}

	@Implement(v1.notarioBilling.reportPayment)
	async reportPayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarioBilling.reportPayment).handler(async ({ input, context }) => {
			requireAuthSession(session)
			await this.billing.reportPaymentToBilling(
				resolveQlegalContext(context, session, req),
				input.invoiceNumber
			)
			return { ok: true as const }
		})
	}
}

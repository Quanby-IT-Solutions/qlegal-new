import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { NotarialRequestsService } from "./notarial-requests.service"

function readQlegal(context: unknown): QlegalSessionContext | null {
	return (context as { qlegal: QlegalSessionContext | null }).qlegal
}

/** Same resolution as the other oRPC controllers: oRPC context first, then the request. */
function resolveQlegalAuth(
	context: unknown,
	session: UserSession,
	req: Request
): QlegalSessionContext {
	const qlegal = readQlegal(context) ?? req.qlegalSessionContext ?? null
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

/** Notarial Request (CTC first): client request, ENP review, super admin final decision. */
@Controller()
export class NotarialRequestsController {
	constructor(private readonly service: NotarialRequestsService) {}

	@Implement(v1.notarialRequests.listEnps)
	async listEnps(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.listEnps).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.listEnps(ctx, input)
		})
	}

	@Implement(v1.notarialRequests.matchEntry)
	async matchEntry(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.matchEntry).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.matchEntry(ctx, input)
		})
	}

	@Implement(v1.notarialRequests.submitCtc)
	async submitCtc(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.submitCtc).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.submitCtc(ctx, input)
		})
	}

	@Implement(v1.notarialRequests.listMine)
	async listMine(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.listMine).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.listMine(ctx)
		})
	}

	@Implement(v1.notarialRequests.listForEnp)
	async listForEnp(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.listForEnp).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.listForEnp(ctx)
		})
	}

	@Implement(v1.notarialRequests.adminList)
	async adminList(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.adminList).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.adminList(ctx, input)
		})
	}

	@Implement(v1.notarialRequests.get)
	async get(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.get).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.get(ctx, input.id)
		})
	}

	@Implement(v1.notarialRequests.cancel)
	async cancel(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.cancel).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.cancel(ctx, input.id)
		})
	}

	@Implement(v1.notarialRequests.enpDecide)
	async enpDecide(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.enpDecide).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.enpDecide(ctx, input)
		})
	}

	@Implement(v1.notarialRequests.enpUpdateFee)
	async enpUpdateFee(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.enpUpdateFee).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.enpUpdateFee(ctx, input)
		})
	}

	@Implement(v1.notarialRequests.submitPayment)
	async submitPayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.submitPayment).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.submitPayment(ctx, input)
		})
	}

	@Implement(v1.notarialRequests.adminConfirmPayment)
	async adminConfirmPayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.adminConfirmPayment).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.adminConfirmPayment(ctx, input.id)
			}
		)
	}

	@Implement(v1.notarialRequests.adminRejectPayment)
	async adminRejectPayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.adminRejectPayment).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.adminRejectPayment(ctx, input)
		})
	}

	@Implement(v1.notarialRequests.adminApprove)
	async adminApprove(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.adminApprove).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.adminApprove(ctx, input)
		})
	}

	@Implement(v1.notarialRequests.adminDecline)
	async adminDecline(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.adminDecline).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.adminDecline(ctx, input)
		})
	}

	@Implement(v1.notarialRequests.getDocumentPdf)
	async getDocumentPdf(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRequests.getDocumentPdf).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.getDocumentPdf(ctx, input)
		})
	}
}

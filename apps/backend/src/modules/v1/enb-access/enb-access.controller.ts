import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"
import { AuditEvent } from "@/shared/decorators/audit-event.decorator"

import { EnbAccessService } from "./enb-access.service"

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
export class EnbAccessController {
	constructor(private readonly service: EnbAccessService) {}

	@Implement(v1.enbAccess.lookupEntry)
	async lookupEntry(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enbAccess.lookupEntry).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.lookupEntry(ctx, input))
		})
	}

	@Implement(v1.enbAccess.submitVirtualRequest)
	@AuditEvent({
		eventType: "enb.virtual_access_request_created",
		targetTable: "enb_access_requests",
	})
	async submitVirtualRequest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enbAccess.submitVirtualRequest).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.submitVirtualRequest(ctx, input))
		})
	}

	@Implement(v1.enbAccess.listMyRequests)
	async listMyRequests(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enbAccess.listMyRequests).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listMyRequests(ctx))
		})
	}

	@Implement(v1.enbAccess.viewGrantedEntry)
	@AuditEvent({
		eventType: "enb.granted_entry_viewed",
		targetTable: "enb_access_requests",
	})
	async viewGrantedEntry(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enbAccess.viewGrantedEntry).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.viewGrantedEntry(ctx, String(input.requestId)))
		})
	}

	@Implement(v1.enbAccess.viewGrantedEnb)
	async viewGrantedEnb(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enbAccess.viewGrantedEnb).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.viewGrantedEnb(ctx, input))
		})
	}

	@Implement(v1.enbAccess.getPaymentStatus)
	async getPaymentStatus(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enbAccess.getPaymentStatus).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.getPaymentStatus(ctx, String(input.requestId)))
		})
	}

	@Implement(v1.enbAccess.listPaymentBrands)
	async listPaymentBrands(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enbAccess.listPaymentBrands).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listPaymentBrands(ctx, String(input.requestId)))
		})
	}

	@Implement(v1.enbAccess.createPayment)
	async createPayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enbAccess.createPayment).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() =>
				this.service.createPayment(
					ctx,
					String(input.requestId),
					typeof input.paymentOptionCode === "string" ? input.paymentOptionCode : undefined
				)
			)
		})
	}

	@Implement(v1.enbAccess.simulatePayment)
	async simulatePayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enbAccess.simulatePayment).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.simulatePayment(ctx, String(input.requestId)))
		})
	}
}

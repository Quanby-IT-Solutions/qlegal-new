import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { NotarialRecordRequestsService } from "./notarial-record-requests.service"

function readQlegal(context: unknown): QlegalSessionContext | null {
	return (context as { qlegal: QlegalSessionContext | null }).qlegal
}

/**
 * Prefer oRPC `context.qlegal` and middleware `req.qlegalSessionContext` so role is not stuck at `none`.
 */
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

/** RON-142 — Inspection and Reproduction requests about an existing ENB entry. */
@Controller()
export class NotarialRecordRequestsController {
	constructor(private readonly service: NotarialRecordRequestsService) {}

	@Implement(v1.notarialRecordRequests.getPrefill)
	async getPrefill(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.getPrefill).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.getPrefill(ctx, input)
		})
	}

	@Implement(v1.notarialRecordRequests.submitInspection)
	async submitInspection(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.submitInspection).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.submitInspection(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.submitReproduction)
	async submitReproduction(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.submitReproduction).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.submitReproduction(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.listMine)
	async listMine(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.listMine).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.listMine(ctx)
		})
	}

	@Implement(v1.notarialRecordRequests.get)
	async get(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.get).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.get(ctx, input.id)
		})
	}

	@Implement(v1.notarialRecordRequests.getDocumentPdf)
	async getDocumentPdf(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.getDocumentPdf).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.getDocumentPdf(ctx, input)
			}
		)
	}
}

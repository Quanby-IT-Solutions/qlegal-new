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

	@Implement(v1.notarialRecordRequests.listForSecretary)
	async listForSecretary(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.listForSecretary).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.listForSecretary(ctx)
		})
	}

	/**
	 * Static `/enp` must register before `/{id}` so Nest does not treat `enp` as an id
	 * (Express matches routes in declaration order; that shadowing returns 404 "Request not found").
	 */
	@Implement(v1.notarialRecordRequests.listForEnp)
	async listForEnp(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.listForEnp).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.listForEnp(ctx, input)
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

	@Implement(v1.notarialRecordRequests.saveEnpUseOnly)
	async saveEnpUseOnly(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.saveEnpUseOnly).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.saveEnpUseOnly(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.requestRequirements)
	async requestRequirements(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.requestRequirements).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.requestRequirements(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.submitAdditionalInfo)
	async submitAdditionalInfo(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.submitAdditionalInfo).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.submitAdditionalInfo(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.approveInspection)
	async approveInspection(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.approveInspection).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.approveInspection(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.declineInspection)
	async declineInspection(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.declineInspection).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.declineInspection(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.acceptReproduction)
	async acceptReproduction(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.acceptReproduction).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.acceptReproduction(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.returnReproduction)
	async returnReproduction(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.returnReproduction).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.returnReproduction(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.sendFeeQuote)
	async sendFeeQuote(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.sendFeeQuote).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.sendFeeQuote(ctx, input)
		})
	}

	@Implement(v1.notarialRecordRequests.submitPayment)
	async submitPayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.submitPayment).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.submitPayment(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.confirmPayment)
	async confirmPayment(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.confirmPayment).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.confirmPayment(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.startVerification)
	async startVerification(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.startVerification).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.startVerification(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.approveReproduction)
	async approveReproduction(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.approveReproduction).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.approveReproduction(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.unableToVerify)
	async unableToVerify(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.unableToVerify).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.unableToVerify(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.confirmAttendance)
	async confirmAttendance(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.confirmAttendance).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.confirmAttendance(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.rescheduleInspection)
	async rescheduleInspection(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.rescheduleInspection).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.rescheduleInspection(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.scheduleInspectionRelease)
	async scheduleInspectionRelease(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.scheduleInspectionRelease).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.scheduleInspectionRelease(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.markNoShow)
	async markNoShow(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.markNoShow).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return this.service.markNoShow(ctx, input)
		})
	}

	@Implement(v1.notarialRecordRequests.signInspectionEntry)
	async signInspectionEntry(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.signInspectionEntry).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.signInspectionEntry(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.recordInspectionOutcome)
	async recordInspectionOutcome(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.recordInspectionOutcome).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.recordInspectionOutcome(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.releaseReproduction)
	async releaseReproduction(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.releaseReproduction).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.releaseReproduction(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.joinInspectionMeeting)
	async joinInspectionMeeting(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.joinInspectionMeeting).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.joinInspectionMeeting(ctx, input)
			}
		)
	}

	@Implement(v1.notarialRecordRequests.getReleaseCopy)
	async getReleaseCopy(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.notarialRecordRequests.getReleaseCopy).handler(
			async ({ input, context }) => {
				const ctx = resolveQlegalAuth(context, session, req)
				return this.service.getReleaseCopy(ctx, input)
			}
		)
	}
}

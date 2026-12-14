import { Controller, Req, UseGuards } from "@nestjs/common"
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
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { PostpaidService } from "./postpaid.service"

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

function requireActorId(session: UserSession): string {
	const actorId = session.user?.id
	if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return actorId
}

@Controller()
export class PostpaidController {
	constructor(private readonly service: PostpaidService) {}

	@Implement(v1.tokens.getPostpaidSummary)
	async getPostpaidSummary(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.getPostpaidSummary).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.getSummary(ctx))
		})
	}

	@Implement(v1.tokens.listPostpaidStatements)
	async listPostpaidStatements(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.listPostpaidStatements).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listStatements(ctx, input))
		})
	}

	@Implement(v1.tokens.listPostpaidUsage)
	async listPostpaidUsage(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.listPostpaidUsage).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listUsage(ctx, input))
		})
	}

	@Implement(v1.tokens.startPostpaidBankTransfer)
	async startPostpaidBankTransfer(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.startPostpaidBankTransfer).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.startBankTransfer(ctx, input.statementId))
		})
	}

	@Implement(v1.tokens.exportPostpaidStatement)
	async exportPostpaidStatement(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.exportPostpaidStatement).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.exportStatementCsv(ctx, input.statementId))
		})
	}

	@Implement(v1.tokens.exportPostpaidStatementPdf)
	async exportPostpaidStatementPdf(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.exportPostpaidStatementPdf).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.exportStatementPdf(ctx, input.statementId))
		})
	}

	@Implement(v1.tokens.adminListPostpaidStatements)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin", "accounting", "maxwell")
	async adminListPostpaidStatements() {
		return implement(v1.tokens.adminListPostpaidStatements).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.adminListStatements(input))
		})
	}

	@Implement(v1.tokens.adminListEnpPostpaidPeriods)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin", "accounting", "maxwell")
	async adminListEnpPostpaidPeriods() {
		return implement(v1.tokens.adminListEnpPostpaidPeriods).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.adminListEnpPeriods(input))
		})
	}

	@Implement(v1.tokens.adminListEnpPostpaidUsage)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin", "accounting", "maxwell")
	async adminListEnpPostpaidUsage() {
		return implement(v1.tokens.adminListEnpPostpaidUsage).handler(async ({ input }) => {
			return runOrpcHandler(() =>
				this.service.adminListEnpUsage({
					userId: input.userId,
					statementId: input.statementId,
					periodKey: input.periodKey,
					billingScope: input.billingScope,
					cursor: input.cursor,
					limit: input.limit,
				})
			)
		})
	}

	@Implement(v1.tokens.adminExportEnpPostpaidStatement)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin", "accounting")
	async adminExportEnpPostpaidStatement() {
		return implement(v1.tokens.adminExportEnpPostpaidStatement).handler(async ({ input }) => {
			return runOrpcHandler(() =>
				this.service.adminExportEnpStatementCsv(input.userId, input.statementId)
			)
		})
	}

	@Implement(v1.tokens.adminExportEnpPostpaidStatementPdf)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin", "accounting")
	async adminExportEnpPostpaidStatementPdf() {
		return implement(v1.tokens.adminExportEnpPostpaidStatementPdf).handler(async ({ input }) => {
			return runOrpcHandler(() =>
				this.service.adminExportEnpStatementPdf(input.userId, input.statementId)
			)
		})
	}

	@Implement(v1.tokens.adminVoidPostpaidStatement)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async adminVoidPostpaidStatement(@Session() session: UserSession) {
		return implement(v1.tokens.adminVoidPostpaidStatement).handler(async ({ input }) => {
			const actorId = requireActorId(session)
			return runOrpcHandler(() =>
				this.service.adminVoidStatement(input.statementId, actorId, input.note)
			)
		})
	}

	@Implement(v1.tokens.adminMarkPostpaidStatementPaid)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin", "accounting", "maxwell")
	async adminMarkPostpaidStatementPaid(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.tokens.adminMarkPostpaidStatementPaid).handler(
			async ({ input, context }) => {
				const actorId = requireActorId(session)
				const actorRole = resolveQlegalAuth(context, session, req).role
				return runOrpcHandler(() =>
					this.service.adminMarkStatementPaid(input.statementId, actorId, input.note, {
						expectedStatus: input.expectedStatus,
						actorRole,
					})
				)
			}
		)
	}

	@Implement(v1.tokens.adminLiftPostpaidSuspension)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async adminLiftPostpaidSuspension() {
		return implement(v1.tokens.adminLiftPostpaidSuspension).handler(async ({ input }) => {
			return runOrpcHandler(() =>
				this.service.adminLiftSuspension(input.userId, input.workspaceSubOrgId)
			)
		})
	}

	@Implement(v1.tokens.adminSetPostpaidCreditLimit)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async adminSetPostpaidCreditLimit() {
		return implement(v1.tokens.adminSetPostpaidCreditLimit).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.adminSetCreditLimit(input))
		})
	}

	@Implement(v1.tokens.createPostpaidReloadRequest)
	async createPostpaidReloadRequest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.createPostpaidReloadRequest).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.createReloadRequest(ctx, input.requestedTokens))
		})
	}

	@Implement(v1.tokens.getOpenPostpaidReloadRequest)
	async getOpenPostpaidReloadRequest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.getOpenPostpaidReloadRequest).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.getOpenReloadRequest(ctx))
		})
	}

	@Implement(v1.tokens.cancelPostpaidReloadRequest)
	async cancelPostpaidReloadRequest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.cancelPostpaidReloadRequest).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.cancelReloadRequest(ctx, input.requestId))
		})
	}

	@Implement(v1.tokens.adminListPostpaidReloadRequests)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async adminListPostpaidReloadRequests() {
		return implement(v1.tokens.adminListPostpaidReloadRequests).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.adminListReloadRequests(input))
		})
	}

	@Implement(v1.tokens.adminApprovePostpaidReloadRequest)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async adminApprovePostpaidReloadRequest(@Session() session: UserSession) {
		return implement(v1.tokens.adminApprovePostpaidReloadRequest).handler(async ({ input }) => {
			const actorUserId = requireActorId(session)
			return runOrpcHandler(() =>
				this.service.adminApproveReloadRequest({
					requestId: input.requestId,
					approvedTokens: input.approvedTokens,
					actorUserId,
				})
			)
		})
	}

	@Implement(v1.tokens.adminRejectPostpaidReloadRequest)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async adminRejectPostpaidReloadRequest(@Session() session: UserSession) {
		return implement(v1.tokens.adminRejectPostpaidReloadRequest).handler(async ({ input }) => {
			const actorUserId = requireActorId(session)
			return runOrpcHandler(() =>
				this.service.adminRejectReloadRequest({
					requestId: input.requestId,
					reason: input.reason,
					actorUserId,
				})
			)
		})
	}

	@Implement(v1.tokens.createPostpaidWaiveRequest)
	async createPostpaidWaiveRequest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.createPostpaidWaiveRequest).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.createWaiveRequest(ctx, input))
		})
	}

	@Implement(v1.tokens.cancelPostpaidWaiveRequest)
	async cancelPostpaidWaiveRequest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.tokens.cancelPostpaidWaiveRequest).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.cancelWaiveRequest(ctx, input.requestId))
		})
	}

	@Implement(v1.tokens.adminListPostpaidWaiveRequests)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin", "accounting", "maxwell")
	async adminListPostpaidWaiveRequests() {
		return implement(v1.tokens.adminListPostpaidWaiveRequests).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.adminListWaiveRequests(input))
		})
	}

	@Implement(v1.tokens.adminGetPostpaidWaiveRequestDetail)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin", "accounting", "maxwell")
	async adminGetPostpaidWaiveRequestDetail() {
		return implement(v1.tokens.adminGetPostpaidWaiveRequestDetail).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.adminGetWaiveRequestDetail(input.requestId))
		})
	}

	@Implement(v1.tokens.adminApprovePostpaidWaiveRequest)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin", "accounting", "maxwell")
	async adminApprovePostpaidWaiveRequest(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.tokens.adminApprovePostpaidWaiveRequest).handler(
			async ({ input, context }) => {
				const actorUserId = requireActorId(session)
				const actorRole = resolveQlegalAuth(context, session, req).role
				return runOrpcHandler(() =>
					this.service.adminApproveWaiveRequest({
						requestId: input.requestId,
						reason: input.reason,
						actorUserId,
						actorRole,
						expectedStatus: input.expectedStatus,
					})
				)
			}
		)
	}

	@Implement(v1.tokens.adminRejectPostpaidWaiveRequest)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin", "accounting", "maxwell")
	async adminRejectPostpaidWaiveRequest(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.tokens.adminRejectPostpaidWaiveRequest).handler(
			async ({ input, context }) => {
				const actorUserId = requireActorId(session)
				const actorRole = resolveQlegalAuth(context, session, req).role
				return runOrpcHandler(() =>
					this.service.adminRejectWaiveRequest({
						requestId: input.requestId,
						reason: input.reason,
						actorUserId,
						actorRole,
						expectedStatus: input.expectedStatus,
					})
				)
			}
		)
	}

	@Implement(v1.tokens.adminGetPostpaidDefaultCreditLimit)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async adminGetPostpaidDefaultCreditLimit() {
		return implement(v1.tokens.adminGetPostpaidDefaultCreditLimit).handler(async () => {
			return runOrpcHandler(() => this.service.getDefaultCreditLimit())
		})
	}

	@Implement(v1.tokens.adminSetPostpaidDefaultCreditLimit)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async adminSetPostpaidDefaultCreditLimit(@Session() session: UserSession) {
		return implement(v1.tokens.adminSetPostpaidDefaultCreditLimit).handler(async ({ input }) => {
			const actorId = requireActorId(session)
			return runOrpcHandler(() =>
				this.service.setDefaultCreditLimit(input.creditLimitTokens, actorId)
			)
		})
	}
}

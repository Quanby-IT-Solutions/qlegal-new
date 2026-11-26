import { Controller, Req, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { FirmClientInviteService } from "../firm-client-invite/firm-client-invite.service"
import { EnterpriseNetworkService } from "./enterprise-network.service"
import { EnterprisesService } from "./enterprises.service"

function sessionContext(req: Request): QlegalSessionContext {
	const ctx = req.qlegalSessionContext
	if (!ctx?.userId) {
		throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	}
	return ctx
}

/** T-014: Operations Admin is denied on every enterprise route, including signed-in-only ones. */
function denyOperationsAdmin(ctx: QlegalSessionContext): QlegalSessionContext {
	if (ctx.role === "maxwell") {
		throw new ORPCError("FORBIDDEN", { message: "You don't have access to this page" })
	}
	return ctx
}

@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("admin", "super_admin", "sub_org_admin")
export class EnterprisesController {
	constructor(
		private readonly service: EnterprisesService,
		private readonly network: EnterpriseNetworkService,
		private readonly clients: FirmClientInviteService
	) {}

	@Implement(v1.enterprise.list)
	async list(@Req() req: Request) {
		return implement(v1.enterprise.list).handler(async () => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.list(ctx))
		})
	}

	@Implement(v1.enterprise.create)
	async create(@Req() req: Request) {
		return implement(v1.enterprise.create).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.create(input, ctx.userId, ctx))
		})
	}

	@Implement(v1.enterprise.move)
	async move(@Req() req: Request) {
		return implement(v1.enterprise.move).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.move(input, ctx.userId, ctx))
		})
	}

	@Implement(v1.enterprise.setStatus)
	async setStatus(@Req() req: Request) {
		return implement(v1.enterprise.setStatus).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.setStatus(input, ctx.userId, ctx))
		})
	}

	@Implement(v1.enterprise.resendAdminInvite)
	async resendAdminInvite(@Req() req: Request) {
		return implement(v1.enterprise.resendAdminInvite).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.resendAdminInvite(input.id, ctx.userId, ctx))
		})
	}

	@Implement(v1.enterprise.listMembers)
	async listMembers(@Req() req: Request) {
		return implement(v1.enterprise.listMembers).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.listMembers(input.id, ctx))
		})
	}

	@Implement(v1.enterprise.transferMember)
	async transferMember(@Req() req: Request) {
		return implement(v1.enterprise.transferMember).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.transferMember(input, ctx.userId, ctx))
		})
	}

	@Implement(v1.enterprise.removeMember)
	async removeMember(@Req() req: Request) {
		return implement(v1.enterprise.removeMember).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.removeMember(input, ctx.userId, ctx))
		})
	}

	@Implement(v1.enterprise.ensureEnpInvite)
	async ensureEnpInvite(@Req() req: Request) {
		return implement(v1.enterprise.ensureEnpInvite).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.service.ensureEnpInvite(input.id, ctx.userId, ctx))
		})
	}

	// --- T-014: clients ------------------------------------------------------------------------

	@Implement(v1.enterprise.listClients)
	async listClients(@Req() req: Request) {
		return implement(v1.enterprise.listClients).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(async () => {
				const node = await this.service.requireEnterprise(input.id, ctx)
				return this.clients.listForEnterprise(node.id, ctx)
			})
		})
	}

	@Implement(v1.enterprise.inviteClient)
	async inviteClient(@Req() req: Request) {
		return implement(v1.enterprise.inviteClient).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(async () => {
				const node = await this.service.requireActiveEnterprise(input.id, ctx)
				const invite = await this.clients.invite(
					{ subOrgId: node.id, email: input.email, name: input.name },
					ctx,
					{ invitedByUserId: ctx.userId }
				)
				await this.service.audit(ctx.userId, "enterprise_client_invited", node.id, {
					inviteId: invite.id,
				})
				return { ok: true as const, email: invite.email }
			})
		})
	}

	@Implement(v1.enterprise.resendClientInvite)
	async resendClientInvite(@Req() req: Request) {
		return implement(v1.enterprise.resendClientInvite).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(async () => {
				const result = await this.clients.resend(input.inviteId, ctx)
				await this.service.audit(ctx.userId, "enterprise_client_invite_resent", result.subOrgId, {
					inviteId: input.inviteId,
				})
				return { ok: true as const, email: result.inviteEmail }
			})
		})
	}

	@Implement(v1.enterprise.revokeClientInvite)
	async revokeClientInvite(@Req() req: Request) {
		return implement(v1.enterprise.revokeClientInvite).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(async () => {
				const result = await this.clients.revoke(input.inviteId, ctx)
				await this.service.audit(ctx.userId, "enterprise_client_invite_revoked", result.subOrgId, {
					inviteId: input.inviteId,
				})
				return { ok: true as const, email: result.inviteEmail }
			})
		})
	}

	@Implement(v1.enterprise.removeClient)
	async removeClient(@Req() req: Request) {
		return implement(v1.enterprise.removeClient).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(async () => {
				const node = await this.service.requireEnterprise(input.id, ctx)
				const result = await this.clients.removeClient(
					{ subOrgId: node.id, userId: input.userId },
					ctx
				)
				await this.service.audit(ctx.userId, "enterprise_client_removed", node.id, {
					userId: input.userId,
				})
				return { ok: true as const, email: result.inviteEmail }
			})
		})
	}

	@Implement(v1.enterprise.clientJoinLink)
	async clientJoinLink(@Req() req: Request) {
		return implement(v1.enterprise.clientJoinLink).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(async () => {
				const node = await this.service.requireActiveEnterprise(input.id, ctx)
				const link = await this.clients.ensureEnterpriseJoinLink(node.id, ctx, {
					rotate: input.rotate,
				})
				if (link.rotated) {
					await this.service.audit(ctx.userId, "enterprise_client_join_link_rotated", node.id, {
						rotate: Boolean(input.rotate),
					})
				}
				return {
					enterpriseId: link.enterpriseId,
					enterpriseName: link.enterpriseName,
					inviteUrl: link.inviteUrl,
				}
			})
		})
	}

	// --- T-014: linking ------------------------------------------------------------------------

	@Implement(v1.enterprise.linkImpact)
	async linkImpact(@Req() req: Request) {
		return implement(v1.enterprise.linkImpact).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.network.linkImpact(input, ctx))
		})
	}

	@Implement(v1.enterprise.unlink)
	async unlink(@Req() req: Request) {
		return implement(v1.enterprise.unlink).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.network.unlink(input, ctx.userId, ctx))
		})
	}

	@Implement(v1.enterprise.listLinkInvites)
	async listLinkInvites(@Req() req: Request) {
		return implement(v1.enterprise.listLinkInvites).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.network.listLinkInvites(input.id, ctx))
		})
	}

	@Implement(v1.enterprise.createLinkInvite)
	async createLinkInvite(@Req() req: Request) {
		return implement(v1.enterprise.createLinkInvite).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.network.createLinkInvite(input, ctx.userId, ctx))
		})
	}

	@Implement(v1.enterprise.resendLinkInvite)
	async resendLinkInvite(@Req() req: Request) {
		return implement(v1.enterprise.resendLinkInvite).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.network.resendLinkInvite(input.inviteId, ctx.userId, ctx))
		})
	}

	@Implement(v1.enterprise.cancelLinkInvite)
	async cancelLinkInvite(@Req() req: Request) {
		return implement(v1.enterprise.cancelLinkInvite).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.network.cancelLinkInvite(input.inviteId, ctx.userId, ctx))
		})
	}

	// --- T-014: bookings -----------------------------------------------------------------------

	@Implement(v1.enterprise.listBookings)
	async listBookings(@Req() req: Request) {
		return implement(v1.enterprise.listBookings).handler(async ({ input }) => {
			const ctx = sessionContext(req)
			return runOrpcHandler(() => this.network.listBookings(input, ctx))
		})
	}
}

/**
 * T-014: department link invites are accepted by the signed-in owner of a root enterprise. The
 * service checks the invite email and ownership; there is no role list because the owner may be
 * any enterprise admin.
 */
@Controller()
@UseGuards(QlegalSessionGuard)
export class EnterpriseLinkInviteController {
	constructor(private readonly network: EnterpriseNetworkService) {}

	@Implement(v1.enterprise.resolveLinkInvite)
	async resolveLinkInvite(@Req() req: Request) {
		return implement(v1.enterprise.resolveLinkInvite).handler(async ({ input }) => {
			const ctx = denyOperationsAdmin(sessionContext(req))
			return runOrpcHandler(() => this.network.resolveLinkInvite(input.token, ctx.userId))
		})
	}

	@Implement(v1.enterprise.acceptLinkInvite)
	async acceptLinkInvite(@Req() req: Request) {
		return implement(v1.enterprise.acceptLinkInvite).handler(async ({ input }) => {
			const ctx = denyOperationsAdmin(sessionContext(req))
			return runOrpcHandler(() => this.network.acceptLinkInvite(input.token, ctx.userId))
		})
	}

	@Implement(v1.enterprise.declineLinkInvite)
	async declineLinkInvite(@Req() req: Request) {
		return implement(v1.enterprise.declineLinkInvite).handler(async ({ input }) => {
			const ctx = denyOperationsAdmin(sessionContext(req))
			return runOrpcHandler(() => this.network.declineLinkInvite(input.token, ctx.userId))
		})
	}
}

@Controller()
export class EnterpriseEnpInviteController {
	constructor(private readonly service: EnterprisesService) {}

	@AllowAnonymous()
	@Implement(v1.enterprise.resolveEnpInvite)
	async resolveEnpInvite(@Req() req: Request) {
		return implement(v1.enterprise.resolveEnpInvite).handler(async ({ input }) => {
			// The session (when present) only adds the viewer's own current enterprise (F3).
			const viewerUserId = req.qlegalSessionContext?.userId ?? null
			return runOrpcHandler(() => this.service.resolveEnpInvite(input.token, viewerUserId))
		})
	}

	@UseGuards(QlegalSessionGuard)
	@Implement(v1.enterprise.claimEnpInvite)
	async claimEnpInvite(@Session() session: UserSession) {
		return implement(v1.enterprise.claimEnpInvite).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			return runOrpcHandler(() => this.service.claimEnpInvite(input.token, userId))
		})
	}
}

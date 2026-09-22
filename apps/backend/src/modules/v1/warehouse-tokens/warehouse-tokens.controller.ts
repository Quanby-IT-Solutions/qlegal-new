import { Controller, Req, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { WarehouseTokensService } from "./warehouse-tokens.service"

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
@UseGuards(QlegalSessionGuard, RoleGuard)
export class WarehouseTokensController {
	constructor(private readonly service: WarehouseTokensService) {}

	@Roles("warehouse")
	@Implement(v1.warehouseTokens.getWarehouseInventory)
	async getWarehouseInventory() {
		return implement(v1.warehouseTokens.getWarehouseInventory).handler(async () => {
			return runOrpcHandler(() => this.service.getWarehouseInventory())
		})
	}

	@Roles("warehouse")
	@Implement(v1.warehouseTokens.stockWarehouse)
	async stockWarehouse(@Session() session: UserSession) {
		return implement(v1.warehouseTokens.stockWarehouse).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.stockWarehouse(actorId, input.tokens))
		})
	}

	@Roles("warehouse")
	@Implement(v1.warehouseTokens.directSupply)
	async directSupply(@Session() session: UserSession) {
		return implement(v1.warehouseTokens.directSupply).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.directSupply(actorId, input.tokens))
		})
	}

	@Roles("warehouse")
	@Implement(v1.warehouseTokens.listSupplyRequests)
	async listSupplyRequests() {
		return implement(v1.warehouseTokens.listSupplyRequests).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.listSupplyRequests(input))
		})
	}

	@Roles("warehouse")
	@Implement(v1.warehouseTokens.approveSupply)
	async approveSupply(@Session() session: UserSession) {
		return implement(v1.warehouseTokens.approveSupply).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.approveSupply(actorId, input.requestId))
		})
	}

	@Roles("warehouse")
	@Implement(v1.warehouseTokens.rejectSupply)
	async rejectSupply(@Session() session: UserSession) {
		return implement(v1.warehouseTokens.rejectSupply).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.rejectSupply(actorId, input.requestId, input.reason))
		})
	}

	@Roles("super_admin")
	@Implement(v1.warehouseTokens.getPlatformInventory)
	async getPlatformInventory() {
		return implement(v1.warehouseTokens.getPlatformInventory).handler(async () => {
			return runOrpcHandler(() => this.service.getPlatformInventory())
		})
	}

	@Roles("super_admin")
	@Implement(v1.warehouseTokens.createSupplyRequest)
	async createSupplyRequest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.warehouseTokens.createSupplyRequest).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.createSupplyRequest(ctx, input.requestedTokens))
		})
	}

	@Roles("super_admin")
	@Implement(v1.warehouseTokens.listMySupplyRequests)
	async listMySupplyRequests() {
		return implement(v1.warehouseTokens.listMySupplyRequests).handler(async () => {
			return runOrpcHandler(() => this.service.listMySupplyRequests())
		})
	}
}

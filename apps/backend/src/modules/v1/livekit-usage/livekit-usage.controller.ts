import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { isAdminRole, resolveEnpUsageContext } from "./lib/resolve-enp-usage-context"
import { LivekitUsageService } from "./livekit-usage.service"

function readQlegal(context: unknown): QlegalSessionContext | null {
	return (context as { qlegal: QlegalSessionContext | null }).qlegal
}

@Controller()
export class LivekitUsageController {
	constructor(private readonly service: LivekitUsageService) {}

	@Implement(v1.livekitUsage.listForEnp)
	async listForEnp(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.livekitUsage.listForEnp).handler(async ({ input, context }) => {
			const ctx = await resolveEnpUsageContext(session, context, req)
			return this.service.listForEnp(ctx, input)
		})
	}

	@Implement(v1.livekitUsage.getAppointmentDetail)
	async getAppointmentDetail(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.livekitUsage.getAppointmentDetail).handler(async ({ input, context }) => {
			const qlegal = readQlegal(context) ?? req.qlegalSessionContext ?? null
			const isAdmin = isAdminRole(qlegal?.role)
			const ctx = isAdmin
				? ({
						userId: session.user!.id,
						sessionId: qlegal?.sessionId ?? "unknown",
						role: qlegal!.role,
						subOrgIds: qlegal?.subOrgIds ?? [],
						complianceAuditAccess: qlegal?.complianceAuditAccess ?? false,
						activeContext: "personal" as const,
						activeSubOrgId: null,
						availableContexts: { personal: true, firm: null },
					} satisfies QlegalSessionContext)
				: await resolveEnpUsageContext(session, context, req)
			return this.service.getAppointmentDetail(ctx, input, isAdmin)
		})
	}

	@Implement(v1.livekitUsage.listForAdmin)
	async listForAdmin(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.livekitUsage.listForAdmin).handler(async ({ input, context }) => {
			if (!session.user?.id) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			const qlegal = readQlegal(context) ?? req.qlegalSessionContext ?? null
			if (!isAdminRole(qlegal?.role)) {
				throw new ORPCError("FORBIDDEN", { message: "Admin access required" })
			}
			return this.service.listForAdmin(input)
		})
	}
}

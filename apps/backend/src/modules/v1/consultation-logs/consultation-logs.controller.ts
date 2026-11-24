import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { ConsultationLogsService } from "./consultation-logs.service"

function readQlegal(context: unknown): QlegalSessionContext | null {
	return (context as { qlegal: QlegalSessionContext | null }).qlegal
}

function assertSuperAdmin(req: Request, session: UserSession, context: unknown): void {
	if (!session.user?.id) {
		throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	}
	const qlegal = readQlegal(context) ?? req.qlegalSessionContext ?? null
	if (qlegal?.role !== "super_admin") {
		throw new ORPCError("FORBIDDEN", { message: "Super admin access required" })
	}
}

@Controller()
export class ConsultationLogsController {
	constructor(private readonly service: ConsultationLogsService) {}

	@Implement(v1.consultationLogs.list)
	async list(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.consultationLogs.list).handler(async ({ input, context }) => {
			assertSuperAdmin(req, session, context)
			return this.service.list(input)
		})
	}
}

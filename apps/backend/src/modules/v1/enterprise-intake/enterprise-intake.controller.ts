import {
	Controller,
	GoneException,
	NotFoundException,
	Req,
	ServiceUnavailableException,
	UseGuards,
} from "@nestjs/common"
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

import { EnterpriseIntakeService } from "./enterprise-intake.service"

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
export class EnterpriseIntakeController {
	constructor(private readonly service: EnterpriseIntakeService) {}

	@Roles("sub_org_admin")
	@Implement(v1.enterpriseIntake.getWorkflow)
	async getWorkflow(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enterpriseIntake.getWorkflow).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.getWorkflow(ctx))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.enterpriseIntake.upsertWorkflow)
	async upsertWorkflow(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enterpriseIntake.upsertWorkflow).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.upsertWorkflow(input, ctx))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.enterpriseIntake.listTokens)
	async listTokens(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enterpriseIntake.listTokens).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listTokens(input, ctx))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.enterpriseIntake.createToken)
	async createToken(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enterpriseIntake.createToken).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.createToken(input, ctx))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.enterpriseIntake.revokeToken)
	async revokeToken(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enterpriseIntake.revokeToken).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.revokeToken(input.id, ctx))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.enterpriseIntake.listSubOrgEnps)
	async listSubOrgEnps(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enterpriseIntake.listSubOrgEnps).handler(async ({ context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listSubOrgEnps(ctx))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.enterpriseIntake.listEnpTemplates)
	async listEnpTemplates(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enterpriseIntake.listEnpTemplates).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listEnpTemplates(input, ctx))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.enterpriseIntake.registerTemplate)
	async registerTemplate(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enterpriseIntake.registerTemplate).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.registerTemplate(input, ctx))
		})
	}

	@Roles("sub_org_admin")
	@Implement(v1.enterpriseIntake.listSubmissions)
	async listSubmissions(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enterpriseIntake.listSubmissions).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.listSubmissions(input, ctx))
		})
	}

	@AllowAnonymous()
	@Implement(v1.enterpriseIntake.resolve)
	async resolve() {
		return implement(v1.enterpriseIntake.resolve).handler(async ({ input }) => {
			try {
				return await this.service.resolve(input.token)
			} catch (e) {
				if (e instanceof NotFoundException) {
					throw new ORPCError("NOT_FOUND", { message: e.message })
				}
				if (e instanceof GoneException) {
					throw new ORPCError("GONE", { message: e.message })
				}
				if (e instanceof ServiceUnavailableException) {
					throw new ORPCError("SERVICE_UNAVAILABLE", { message: e.message })
				}
				return runOrpcHandler(async () => {
					throw e
				})
			}
		})
	}

	@Implement(v1.enterpriseIntake.submit)
	async submit(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.enterpriseIntake.submit).handler(async ({ input, context }) => {
			const ctx = resolveQlegalAuth(context, session, req)
			return runOrpcHandler(() => this.service.submit(input, ctx))
		})
	}
}

import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { IenAttestationService } from "./ien-attestation.service"

function readQlegal(context: unknown): QlegalSessionContext | null {
	return (context as { qlegal: QlegalSessionContext | null }).qlegal
}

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

@Controller()
export class IenAttestationController {
	constructor(private readonly service: IenAttestationService) {}

	@Implement(v1.ienAttestation.listTemplates)
	async listTemplates(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.ienAttestation.listTemplates).handler(async ({ context }) => {
			const qlegal = resolveQlegalAuth(context, session, req)
			return this.service.listTemplates(qlegal)
		})
	}

	@Implement(v1.ienAttestation.upsertTemplate)
	async upsertTemplate(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.ienAttestation.upsertTemplate).handler(async ({ input, context }) => {
			const qlegal = resolveQlegalAuth(context, session, req)
			return this.service.upsertTemplate(qlegal, input)
		})
	}

	@Implement(v1.ienAttestation.resetTemplate)
	async resetTemplate(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.ienAttestation.resetTemplate).handler(async ({ input, context }) => {
			const qlegal = resolveQlegalAuth(context, session, req)
			return this.service.resetTemplate(qlegal, input)
		})
	}

	@Implement(v1.ienAttestation.templateReadiness)
	async templateReadiness(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.ienAttestation.templateReadiness).handler(async ({ input, context }) => {
			const qlegal = resolveQlegalAuth(context, session, req)
			return this.service.resolveTemplateReadiness(qlegal, input)
		})
	}
}

import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { EnpSavedAddressesService } from "./enp-saved-addresses.service"

function resolveQlegalContext(context: unknown, session: UserSession): QlegalSessionContext {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	const qlegal = (context as { qlegal: QlegalSessionContext | null }).qlegal
	if (!qlegal?.userId) {
		return {
			userId,
			sessionId: "unknown",
			role: "none",
			subOrgIds: [],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		}
	}
	if (qlegal.userId !== userId) {
		throw new ORPCError("FORBIDDEN", {
			message: "Session context does not match authenticated user",
		})
	}
	return qlegal
}

@Controller()
export class EnpSavedAddressesController {
	constructor(private readonly service: EnpSavedAddressesService) {}

	@Implement(v1.enpSavedAddress.listMine)
	async listMine(@Session() session: UserSession) {
		return implement(v1.enpSavedAddress.listMine).handler(async ({ context }) => {
			return this.service.listMine(resolveQlegalContext(context, session))
		})
	}

	@Implement(v1.enpSavedAddress.delete)
	async delete(@Session() session: UserSession) {
		return implement(v1.enpSavedAddress.delete).handler(async ({ input, context }) => {
			return this.service.delete(resolveQlegalContext(context, session), input.id)
		})
	}
}

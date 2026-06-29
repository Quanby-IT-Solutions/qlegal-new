import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { v1 } from "@/config/api-versions.config"
import { AuditEvent } from "@/shared/decorators/audit-event.decorator"

import { ContractCopilotService } from "./contract-copilot.service"

@Controller()
export class ContractCopilotController {
	constructor(private readonly service: ContractCopilotService) {}

	private context(req: Request, session: UserSession) {
		const userId = session.user?.id
		if (!userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}
		return {
			userId,
			subOrgId: req.qlegalSessionContext?.subOrgIds?.[0],
		}
	}

	@AuditEvent({ eventType: "contract_copilot.chat", targetTable: "contract_copilot_runs" })
	@Implement(v1.contractCopilot.chat)
	async chat(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.contractCopilot.chat).handler(({ input }) =>
			this.service.chat(this.context(req, session), input)
		)
	}

	@AuditEvent({ eventType: "contract_copilot.create", targetTable: "contract_copilot_runs" })
	@Implement(v1.contractCopilot.create)
	async create(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.contractCopilot.create).handler(({ input }) =>
			this.service.create(this.context(req, session), input)
		)
	}

	@AuditEvent({ eventType: "contract_copilot.revise", targetTable: "contract_copilot_runs" })
	@Implement(v1.contractCopilot.revise)
	async revise(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.contractCopilot.revise).handler(({ input }) =>
			this.service.revise(this.context(req, session), input)
		)
	}

	@AuditEvent({ eventType: "contract_copilot.suggest", targetTable: "contract_copilot_runs" })
	@Implement(v1.contractCopilot.suggest)
	async suggest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.contractCopilot.suggest).handler(({ input }) =>
			this.service.suggest(this.context(req, session), input)
		)
	}

	@AuditEvent({ eventType: "contract_copilot.review", targetTable: "contract_copilot_runs" })
	@Implement(v1.contractCopilot.review)
	async review(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.contractCopilot.review).handler(({ input }) =>
			this.service.review(this.context(req, session), input)
		)
	}
}

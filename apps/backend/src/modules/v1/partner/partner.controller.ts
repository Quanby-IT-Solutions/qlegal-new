import { Controller, Req, UnauthorizedException, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"
import {
	IntegrationApiKeyGuard,
	RequireIntegrationScope,
} from "@/modules/v1/external-api/integration-api-key.guard"

import { PartnerDocumentsService } from "./partner-documents.service"
import { PartnerService } from "./partner.service"

function requireApiKeyId(req: Request): string {
	const id = req.integrationApiKey?.id
	if (!id) throw new UnauthorizedException("API key required")
	return id
}

/** Server-to-server partner routes (integration API key, `notarization` scope). */
@Controller()
@AllowAnonymous()
@UseGuards(IntegrationApiKeyGuard)
@RequireIntegrationScope("notarization")
export class PartnerController {
	constructor(
		private readonly service: PartnerService,
		private readonly documents: PartnerDocumentsService
	) {}

	@Implement(v1.partner.exchangeCode)
	async exchangeCode(@Req() req: Request) {
		return implement(v1.partner.exchangeCode).handler(async ({ input }) =>
			runOrpcHandler(() => this.service.exchangeCode(requireApiKeyId(req), input))
		)
	}

	@Implement(v1.partner.listUsers)
	async listUsers(@Req() req: Request) {
		return implement(v1.partner.listUsers).handler(async ({ input }) =>
			runOrpcHandler(() => this.service.listUsers(requireApiKeyId(req), input))
		)
	}

	@Implement(v1.partner.getUser)
	async getUser(@Req() req: Request) {
		return implement(v1.partner.getUser).handler(async ({ input }) =>
			runOrpcHandler(() => this.service.getUser(requireApiKeyId(req), input.userId))
		)
	}

	@Implement(v1.partner.unlinkUser)
	async unlinkUser(@Req() req: Request) {
		return implement(v1.partner.unlinkUser).handler(async ({ input }) =>
			runOrpcHandler(() => this.service.unlinkUser(requireApiKeyId(req), input.userId))
		)
	}

	@Implement(v1.partner.listWebhookDeliveries)
	async listWebhookDeliveries(@Req() req: Request) {
		return implement(v1.partner.listWebhookDeliveries).handler(async ({ input }) =>
			runOrpcHandler(() => this.service.listWebhookDeliveries(requireApiKeyId(req), input))
		)
	}

	@Implement(v1.partner.testWebhook)
	async testWebhook(@Req() req: Request) {
		return implement(v1.partner.testWebhook).handler(async () =>
			runOrpcHandler(() => this.service.testWebhook(requireApiKeyId(req)))
		)
	}

	@Implement(v1.partner.getDocument)
	async getDocument(@Req() req: Request) {
		return implement(v1.partner.getDocument).handler(async ({ input }) =>
			runOrpcHandler(() => this.documents.get(requireApiKeyId(req), input.id))
		)
	}
}

function requireUserId(session: UserSession, req: Request): string {
	const userId = session?.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	if (req.partnerDelegation) {
		throw new ORPCError("FORBIDDEN", { message: "Not available to partner integrations" })
	}
	return userId
}

/** Consent + connected-apps routes for the signed-in QLegal user (web `/connect`, settings). */
@Controller()
export class PartnerConnectController {
	constructor(
		private readonly service: PartnerService,
		private readonly documents: PartnerDocumentsService
	) {}

	@Implement(v1.partnerConnect.prepareRmsUpload)
	async prepareRmsUpload(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.partnerConnect.prepareRmsUpload).handler(async ({ input, context }) =>
			runOrpcHandler(() => {
				const userId = requireUserId(session, req)
				const qlegal =
					(context as { qlegal?: QlegalSessionContext | null }).qlegal ??
					req.qlegalSessionContext ??
					null
				if (!qlegal || qlegal.userId !== userId) throw new ORPCError("UNAUTHORIZED")
				return this.documents.prepareRmsUpload(qlegal, input.token, input.notaryId, input.clientUserId)
			})
		)
	}

	@Implement(v1.partnerConnect.authorize)
	async authorize(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.partnerConnect.authorize).handler(async ({ input }) =>
			runOrpcHandler(() => this.service.authorize(requireUserId(session, req), input))
		)
	}

	@Implement(v1.partnerConnect.approve)
	async approve(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.partnerConnect.approve).handler(async ({ input }) =>
			runOrpcHandler(() => this.service.approve(requireUserId(session, req), input))
		)
	}

	@Implement(v1.partnerConnect.attribute)
	async attribute(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.partnerConnect.attribute).handler(async ({ input }) =>
			runOrpcHandler(() =>
				this.service.attributeRegistration(requireUserId(session, req), input.clientId)
			)
		)
	}

	@Implement(v1.partnerConnect.listLinks)
	async listLinks(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.partnerConnect.listLinks).handler(async () =>
			runOrpcHandler(() => this.service.listLinksForUser(requireUserId(session, req)))
		)
	}

	@Implement(v1.partnerConnect.revokeLink)
	async revokeLink(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.partnerConnect.revokeLink).handler(async ({ input }) =>
			runOrpcHandler(() => this.service.revokeLinkForUser(requireUserId(session, req), input.id))
		)
	}

	@Implement(v1.partnerConnect.getHandoff)
	async getHandoff(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.partnerConnect.getHandoff).handler(async ({ input }) =>
			runOrpcHandler(() => this.documents.getHandoff(requireUserId(session, req), input.token))
		)
	}

	@Implement(v1.partnerConnect.submitHandoff)
	async submitHandoff(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.partnerConnect.submitHandoff).handler(async ({ input, context }) =>
			runOrpcHandler(() => {
				const userId = requireUserId(session, req)
				const qlegal =
					(context as { qlegal?: QlegalSessionContext | null }).qlegal ??
					req.qlegalSessionContext ??
					null
				if (!qlegal || qlegal.userId !== userId) {
					throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
				}
				return this.documents.submitHandoff(qlegal, input.token, input.sessionMode)
			})
		)
	}
}

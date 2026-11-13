import { Controller, Req, Res, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request, Response } from "express"

import { v1 } from "@/config/api-versions.config"
import {
	IntegrationApiKeyGuard,
	RequireIntegrationScope,
} from "@/modules/v1/external-api/integration-api-key.guard"

import { PartnerLinkingService } from "./partner-linking.service"

function partner(req: Request, res: Response): string {
	res.setHeader("Cache-Control", "no-store")
	if (!req.integrationApiKey?.id) throw new ORPCError("UNAUTHORIZED")
	return req.integrationApiKey.id
}
function owner(req: Request, res: Response, session: UserSession): string {
	res.setHeader("Cache-Control", "no-store")
	if (!session?.user?.id) throw new ORPCError("UNAUTHORIZED")
	if (req.partnerDelegation) throw new ORPCError("FORBIDDEN")
	return session.user.id
}

@Controller()
@AllowAnonymous()
@UseGuards(IntegrationApiKeyGuard)
@RequireIntegrationScope("notarization")
export class PartnerLinkingController {
	constructor(private readonly service: PartnerLinkingService) {}
	@Implement(v1.partnerLinking.create)
	create(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
		return implement(v1.partnerLinking.create).handler(({ input }) =>
			this.service.create(partner(req, res), input, req.ip ?? "unknown")
		)
	}
	@Implement(v1.partnerLinking.getRequest)
	getRequest(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
		return implement(v1.partnerLinking.getRequest).handler(({ input }) =>
			this.service.getRequest(partner(req, res), input.id)
		)
	}
	@Implement(v1.partnerLinking.confirm)
	confirm(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
		return implement(v1.partnerLinking.confirm).handler(({ input }) =>
			this.service.confirm(partner(req, res), input, req.ip ?? "unknown")
		)
	}
	@Implement(v1.partnerLinking.getConnection)
	getConnection(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
		return implement(v1.partnerLinking.getConnection).handler(({ input }) =>
			this.service.getConnection(partner(req, res), input.id)
		)
	}
	@Implement(v1.partnerLinking.revoke)
	revoke(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
		return implement(v1.partnerLinking.revoke).handler(({ input }) =>
			this.service.revoke(input.id, { apiKeyId: partner(req, res) })
		)
	}
}

@Controller()
export class PartnerLinkConsentController {
	constructor(private readonly service: PartnerLinkingService) {}
	@Implement(v1.partnerLinkConsent.getConnection)
	getConnection(
		@Req() req: Request,
		@Res({ passthrough: true }) res: Response,
		@Session() session: UserSession
	) {
		return implement(v1.partnerLinkConsent.getConnection).handler(({ input }) =>
			this.service.ownerConnection(owner(req, res, session), input.id)
		)
	}
	@Implement(v1.partnerLinkConsent.documentConsent)
	documentConsent(
		@Req() req: Request,
		@Res({ passthrough: true }) res: Response,
		@Session() session: UserSession
	) {
		return implement(v1.partnerLinkConsent.documentConsent).handler(({ input }) =>
			this.service.documentConsent(owner(req, res, session), input.id, input.enabled)
		)
	}

	@Implement(v1.partnerLinkConsent.get)
	get(
		@Req() req: Request,
		@Res({ passthrough: true }) res: Response,
		@Session() session: UserSession
	) {
		return implement(v1.partnerLinkConsent.get).handler(({ input }) =>
			this.service.consent(owner(req, res, session), input.id)
		)
	}
	@Implement(v1.partnerLinkConsent.approve)
	approve(
		@Req() req: Request,
		@Res({ passthrough: true }) res: Response,
		@Session() session: UserSession
	) {
		return implement(v1.partnerLinkConsent.approve).handler(({ input }) =>
			this.service.approve(owner(req, res, session), input.id)
		)
	}
	@Implement(v1.partnerLinkConsent.reject)
	reject(
		@Req() req: Request,
		@Res({ passthrough: true }) res: Response,
		@Session() session: UserSession
	) {
		return implement(v1.partnerLinkConsent.reject).handler(({ input }) =>
			this.service.reject(owner(req, res, session), input.id)
		)
	}
	@Implement(v1.partnerLinkConsent.list)
	list(
		@Req() req: Request,
		@Res({ passthrough: true }) res: Response,
		@Session() session: UserSession
	) {
		return implement(v1.partnerLinkConsent.list).handler(() =>
			this.service.list(owner(req, res, session))
		)
	}
	@Implement(v1.partnerLinkConsent.revoke)
	revoke(
		@Req() req: Request,
		@Res({ passthrough: true }) res: Response,
		@Session() session: UserSession
	) {
		return implement(v1.partnerLinkConsent.revoke).handler(({ input }) =>
			this.service.revoke(input.id, { userId: owner(req, res, session) })
		)
	}
}

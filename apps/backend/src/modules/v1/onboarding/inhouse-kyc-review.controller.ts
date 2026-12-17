import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import {
	BadRequestException,
	Body,
	Controller,
	Get,
	Headers,
	HttpCode,
	Param,
	Post,
	Query,
	Req,
	Res,
	UnauthorizedException,
	UseGuards,
	UseInterceptors,
} from "@nestjs/common"
import { createHash, timingSafeEqual } from "node:crypto"
import type { Request, Response } from "express"

import { SessionContextInterceptor } from "@/common/session/session-context.interceptor"
import { env } from "@/config/env.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { InhouseKycReviewService, type InhouseKycReviewDecisionInput } from "./inhouse-kyc-review.service"

async function sendImage(service: InhouseKycReviewService, id: string, slot: string, res: Response) {
	const img = await service.image(id, slot)
	res.setHeader("Content-Type", img.contentType || "image/jpeg")
	if (img.contentLength) res.setHeader("Content-Length", String(img.contentLength))
	res.setHeader("Cache-Control", "no-store, private")
	res.setHeader("X-Content-Type-Options", "nosniff")
	img.stream.pipe(res)
}

/** In-house eKYC review queue in the notario.ph admin (admins and super admins). */
@Controller({ path: "admin/inhouse-kyc", version: "1" })
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("admin", "super_admin")
export class AdminInhouseKycReviewController {
	constructor(private readonly service: InhouseKycReviewService) {}

	@Get("reviews")
	@UseInterceptors(SessionContextInterceptor)
	list(@Query("state") state?: string, @Query("limit") limit?: string, @Query("offset") offset?: string) {
		return this.service.list({ state, limit: Number(limit), offset: Number(offset) })
	}

	@Get("stats")
	@UseInterceptors(SessionContextInterceptor)
	stats(@Query("days") days?: string) {
		return this.service.stats(Math.min(Math.max(Number(days) || 7, 1), 90))
	}

	@Get("reviews/:id")
	@UseInterceptors(SessionContextInterceptor)
	detail(@Param("id") id: string) {
		return this.service.detail(id)
	}

	@Get("reviews/:id/image/:slot")
	@UseInterceptors(SessionContextInterceptor)
	async image(@Param("id") id: string, @Param("slot") slot: string, @Res() res: Response) {
		await sendImage(this.service, id, slot, res)
	}

	@Post("reviews/:id/decision")
	@HttpCode(200)
	@UseInterceptors(SessionContextInterceptor)
	decide(@Param("id") id: string, @Body() body: InhouseKycReviewDecisionInput, @Req() req: Request) {
		const q = req.qlegalSessionContext
		if (!q?.userId) throw new BadRequestException("Missing session")
		return this.service.decide(id, body, { type: "admin", userId: q.userId })
	}
}

function tokenOk(header: string | undefined): boolean {
	const expected = env.QKYC_REVIEW_API_TOKEN?.trim()
	if (!expected) return false
	const got = (header ?? "").replace(/^Bearer\s+/i, "").trim()
	if (!got) return false
	const a = createHash("sha256").update(got).digest()
	const b = createHash("sha256").update(expected).digest()
	return timingSafeEqual(a, b)
}

/**
 * Same review queue for Hyper Q (Quanby's KYC review bot): Authorization: Bearer QKYC_REVIEW_API_TOKEN.
 * Off when the token is unset. Decisions are recorded as reviewer type "hyperq".
 */
@Controller({ path: "inhouse-kyc/review-api", version: "1" })
@AllowAnonymous()
export class InhouseKycReviewApiController {
	constructor(private readonly service: InhouseKycReviewService) {}

	private auth(h: string | undefined) {
		if (!tokenOk(h)) throw new UnauthorizedException("invalid review API token")
	}

	@Get("cases")
	list(
		@Headers("authorization") a: string | undefined,
		@Query("state") state?: string,
		@Query("limit") limit?: string,
		@Query("offset") offset?: string
	) {
		this.auth(a)
		return this.service.list({ state, limit: Number(limit), offset: Number(offset) })
	}

	@Get("stats")
	stats(@Headers("authorization") a: string | undefined, @Query("days") days?: string) {
		this.auth(a)
		return this.service.stats(Math.min(Math.max(Number(days) || 7, 1), 90))
	}

	@Get("cases/:id")
	detail(@Headers("authorization") a: string | undefined, @Param("id") id: string) {
		this.auth(a)
		return this.service.detail(id)
	}

	@Get("cases/:id/image/:slot")
	async image(
		@Headers("authorization") a: string | undefined,
		@Param("id") id: string,
		@Param("slot") slot: string,
		@Res() res: Response
	) {
		this.auth(a)
		await sendImage(this.service, id, slot, res)
	}

	@Post("cases/:id/decision")
	@HttpCode(200)
	decide(
		@Headers("authorization") a: string | undefined,
		@Param("id") id: string,
		@Body() body: InhouseKycReviewDecisionInput & { reviewer?: string }
	) {
		this.auth(a)
		const name = typeof body?.reviewer === "string" && body.reviewer.trim() ? body.reviewer.trim().slice(0, 60) : "Hyper Q"
		return this.service.decide(id, body, { type: "hyperq", name })
	}
}

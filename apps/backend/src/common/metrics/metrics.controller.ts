import { Controller, Get, Header, Headers, Res, UnauthorizedException } from "@nestjs/common"
import { timingSafeEqual } from "node:crypto"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Response } from "express"

import { env } from "@/config/env.config"

import { MetricsService } from "./metrics.service"

function bearerToken(authorization?: string): string | undefined {
	const [scheme, token, ...extra] = authorization?.trim().split(/\s+/) ?? []
	if (scheme?.toLowerCase() !== "bearer" || !token || extra.length > 0) return undefined
	return token
}

function tokenMatches(actual: string, expected: string): boolean {
	const actualBuffer = Buffer.from(actual)
	const expectedBuffer = Buffer.from(expected)
	return (
		actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer)
	)
}

@Controller({ path: "metrics", version: "1" })
export class MetricsController {
	constructor(private readonly metrics: MetricsService) {}

	@Get()
	@AllowAnonymous()
	@Header("Cache-Control", "no-store")
	async scrape(
		@Res() response: Response,
		@Headers("authorization") authorization?: string
	): Promise<void> {
		const expectedToken = env.METRICS_SCRAPE_TOKEN?.trim()
		const actualToken = bearerToken(authorization)
		if (!expectedToken || !actualToken || !tokenMatches(actualToken, expectedToken)) {
			throw new UnauthorizedException("Invalid metrics scrape token")
		}

		const body = await this.metrics.renderPrometheus()
		response.status(200).type(this.metrics.contentType()).send(body)
	}
}

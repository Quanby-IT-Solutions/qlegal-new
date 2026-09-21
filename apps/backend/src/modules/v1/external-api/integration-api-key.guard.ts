import {
	CanActivate,
	ExecutionContext,
	Injectable,
	UnauthorizedException,
} from "@nestjs/common"
import { and, eq, gt, isNull, or } from "drizzle-orm"
import type { Request } from "express"

import { integrationApiKeys } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"

import {
	hashIntegrationApiKey,
	INTEGRATION_ENPS_READ_SCOPE,
	readIntegrationApiKeyFromHeaders,
} from "./lib/integration-api-key"

export type IntegrationApiKeyContext = {
	id: string
	name: string
	scopes: string[]
}

@Injectable()
export class IntegrationApiKeyGuard implements CanActivate {
	constructor(private readonly rateLimit: SlidingWindowRateLimitService) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const req = context.switchToHttp().getRequest<Request>()
		const plaintext = readIntegrationApiKeyFromHeaders(req.headers)
		if (!plaintext) {
			throw new UnauthorizedException("API key required (Authorization: Bearer or X-Api-Key)")
		}

		const keyHash = hashIntegrationApiKey(plaintext)
		const now = new Date()

		const [row] = await db
			.select({
				id: integrationApiKeys.id,
				name: integrationApiKeys.name,
				scopes: integrationApiKeys.scopes,
				revokedAt: integrationApiKeys.revokedAt,
				expiresAt: integrationApiKeys.expiresAt,
			})
			.from(integrationApiKeys)
			.where(eq(integrationApiKeys.keyHash, keyHash))
			.limit(1)

		if (!row || row.revokedAt) {
			throw new UnauthorizedException("Invalid or revoked API key")
		}
		if (row.expiresAt && row.expiresAt.getTime() <= now.getTime()) {
			throw new UnauthorizedException("API key expired")
		}

		const scopes = row.scopes ?? []
		if (!scopes.includes(INTEGRATION_ENPS_READ_SCOPE)) {
			throw new UnauthorizedException("API key missing required scope: enps:read")
		}

		await this.rateLimit.check(`integration-api-key:${row.id}`, {
			limit: 120,
			windowMs: 60_000,
			message: "Integration API rate limit exceeded. Try again shortly.",
			failClosed: true,
		})

		void db
			.update(integrationApiKeys)
			.set({ lastUsedAt: now, updatedAt: now })
			.where(
				and(
					eq(integrationApiKeys.id, row.id),
					isNull(integrationApiKeys.revokedAt),
					or(isNull(integrationApiKeys.expiresAt), gt(integrationApiKeys.expiresAt, now))
				)
			)
			.catch(() => undefined)

		req.integrationApiKey = {
			id: row.id,
			name: row.name,
			scopes,
		}
		return true
	}
}

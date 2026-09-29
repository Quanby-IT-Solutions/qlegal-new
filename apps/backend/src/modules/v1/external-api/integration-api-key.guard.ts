import {
	CanActivate,
	ExecutionContext,
	Injectable,
	SetMetadata,
	UnauthorizedException,
} from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import { and, eq, gt, isNull, or } from "drizzle-orm"
import type { Request } from "express"

import { integrationApiKeys } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"

import {
	hashIntegrationApiKey,
	INTEGRATION_ENPS_READ_SCOPE,
	type IntegrationApiKeyScope,
	readIntegrationApiKeyFromHeaders,
} from "./lib/integration-api-key"

export type IntegrationApiKeyContext = {
	id: string
	name: string
	scopes: string[]
}

const REQUIRED_SCOPE_KEY = "integration-api-key:required-scope"

/** Scope required by `IntegrationApiKeyGuard` on a controller or handler (default `enps:read`). */
export const RequireIntegrationScope = (scope: IntegrationApiKeyScope) =>
	SetMetadata(REQUIRED_SCOPE_KEY, scope)

@Injectable()
export class IntegrationApiKeyGuard implements CanActivate {
	constructor(
		private readonly rateLimit: SlidingWindowRateLimitService,
		private readonly reflector: Reflector
	) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const req = context.switchToHttp().getRequest<Request>()
		const plaintext = readIntegrationApiKeyFromHeaders(req.headers)
		if (!plaintext) {
			throw new UnauthorizedException("API key required (Authorization: Bearer or X-Api-Key)")
		}

		const requiredScope =
			this.reflector.getAllAndOverride<IntegrationApiKeyScope | undefined>(REQUIRED_SCOPE_KEY, [
				context.getHandler(),
				context.getClass(),
			]) ?? INTEGRATION_ENPS_READ_SCOPE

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
		if (!scopes.includes(requiredScope)) {
			throw new UnauthorizedException(`API key missing required scope: ${requiredScope}`)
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

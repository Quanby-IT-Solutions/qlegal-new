import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, eq } from "drizzle-orm"

import {
	APPLE_APP_BUNDLE_IDENTIFIER,
	exchangeAppleAuthorizationCode,
	resolveAppleOAuthCredentials,
} from "@repo/auth/apple-oauth"
import { accounts } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"

/** One call per sign-in; this only bounds abuse of a route that spends Apple API calls. */
const AUTHORIZATION_LIMIT = { limit: 10, windowMs: 10 * 60_000 }

/**
 * Keeps the Apple refresh token that native sign-in never delivers, so that account deletion
 * can revoke it (Guideline 5.1.1(v)). The code, tokens and secret are never logged or returned.
 */
@Injectable()
export class AuthAppleService {
	private readonly logger = new Logger(AuthAppleService.name)

	constructor(private readonly rateLimit: SlidingWindowRateLimitService) {}

	async storeAuthorization(userId: string, authorizationCode: string): Promise<void> {
		const credentials = resolveAppleOAuthCredentials({
			APPLE_CLIENT_ID: process.env.APPLE_CLIENT_ID,
			APPLE_CLIENT_SECRET: process.env.APPLE_CLIENT_SECRET,
		})
		// Indistinguishable from a route that does not exist on a backend without Apple.
		if (!credentials) throw new ORPCError("NOT_FOUND", { message: "Not found" })

		await this.rateLimit.check(`apple-authorization:${userId}`, {
			...AUTHORIZATION_LIMIT,
			message: "Too many attempts. Please try again later.",
			failClosed: true,
		})

		const [account] = await db
			.select({ accountId: accounts.accountId })
			.from(accounts)
			.where(and(eq(accounts.userId, userId), eq(accounts.providerId, "apple")))
			.limit(1)
		if (!account) {
			throw new ORPCError("FORBIDDEN", { message: "No Apple account is linked to this user" })
		}

		const exchanged = await exchangeAppleAuthorizationCode({
			code: authorizationCode,
			clientSecret: credentials.clientSecret,
		})
		if (!exchanged.ok) {
			this.logger.warn(`Apple code exchange failed (${exchanged.reason})`)
			throw new ORPCError("BAD_REQUEST", { message: "Invalid authorization code" })
		}

		if (
			exchanged.audience !== APPLE_APP_BUNDLE_IDENTIFIER ||
			exchanged.subject !== account.accountId
		) {
			throw new ORPCError("FORBIDDEN", { message: "Authorization does not match this account" })
		}

		await db
			.update(accounts)
			.set({ refreshToken: exchanged.refreshToken, updatedAt: new Date() })
			.where(
				and(
					eq(accounts.userId, userId),
					eq(accounts.providerId, "apple"),
					eq(accounts.accountId, account.accountId)
				)
			)
	}
}

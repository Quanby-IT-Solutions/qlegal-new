import { Injectable, Logger } from "@nestjs/common"
import { and, eq } from "drizzle-orm"

import { resolveAppleOAuthCredentials, revokeAppleToken } from "@repo/auth/apple-oauth"
import { accounts } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * Revokes the user's Sign in with Apple grant when they ask for deletion (App Store
 * Guideline 5.1.1(v)). Best effort: a failure is logged as a status or error class only —
 * never a token, the client secret, or Apple's response body — and never blocks deletion.
 */
@Injectable()
export class AppleAccountRevoker {
	private readonly logger = new Logger(AppleAccountRevoker.name)

	async revokeForUser(userId: string): Promise<void> {
		try {
			// Read at call time, not via `env.config`: keeps this module free of the boot-time env
			// validation (and so of PrivacyService's unit specs). Keys are declared in env.config.ts.
			const credentials = resolveAppleOAuthCredentials({
				APPLE_CLIENT_ID: process.env.APPLE_CLIENT_ID,
				APPLE_CLIENT_SECRET: process.env.APPLE_CLIENT_SECRET,
			})
			if (!credentials) return

			const [account] = await db
				.select({ refreshToken: accounts.refreshToken, accessToken: accounts.accessToken })
				.from(accounts)
				.where(and(eq(accounts.userId, userId), eq(accounts.providerId, "apple")))
				.limit(1)
			if (!account) return

			// Native (id-token) sign-in stores no Apple tokens; there is then nothing to revoke here.
			const token = account.refreshToken ?? account.accessToken
			if (!token) return

			const result = await revokeAppleToken({
				...credentials,
				token,
				tokenTypeHint: account.refreshToken ? "refresh_token" : "access_token",
			})
			if (!result.revoked) {
				this.logger.warn(`Apple token revoke failed (${result.reason}); deletion continues`)
			}
		} catch (error) {
			this.logger.warn(
				`Apple token revoke errored (${error instanceof Error ? error.name : "unknown"}); deletion continues`
			)
		}
	}
}

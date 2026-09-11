import { Injectable, Logger } from "@nestjs/common"
import { eq } from "drizzle-orm"

import { adobeSignSubOrgCredentials } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { encryptEnvelopeString } from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

import type { AdobeSignApiCredentials } from "./resolve-adobe-sign-credentials"

type OAuthTokenResponse = {
	access_token: string
	refresh_token?: string
	expires_in?: number
}

type CacheEntry = {
	accessToken: string
	expiresAt: number
}

/**
 * Isolated per-sub-org OAuth access-token cache, separate from AdobeSignAuthService
 * (which stays untouched and keeps serving the global/parent flow). Adobe access
 * tokens are short-lived (~1h); this refreshes ~60s early and shares one in-flight
 * refresh per sub-org rather than firing duplicate requests.
 *
 * Unlike the global flow (which only logs a warning telling the admin to update
 * .env when Adobe rotates the refresh token), rotation here is written straight
 * back to the sub-org's DB row — the whole point of this table existing is that
 * nobody has to SSH in and edit env vars per firm.
 */
@Injectable()
export class AdobeSignSubOrgTokenCache {
	private readonly log = new Logger(AdobeSignSubOrgTokenCache.name)
	private readonly cache = new Map<string, CacheEntry>()
	private readonly refreshInFlight = new Map<string, Promise<string>>()

	async getAccessToken(creds: AdobeSignApiCredentials): Promise<string> {
		const subOrgId = creds.subOrgId
		if (!subOrgId) {
			throw new Error("Adobe Sign sub-org credentials are missing a subOrgId")
		}
		if (!creds.oauthRefreshToken) {
			throw new Error(
				`Sub-org ${subOrgId} has not completed the Adobe Sign consent flow yet (no refresh token stored)`
			)
		}

		const now = Date.now()
		const cached = this.cache.get(subOrgId)
		if (cached && now < cached.expiresAt) return cached.accessToken

		const inFlight = this.refreshInFlight.get(subOrgId)
		if (inFlight) return inFlight

		const refreshPromise = this.refresh(creds).finally(() => {
			this.refreshInFlight.delete(subOrgId)
		})
		this.refreshInFlight.set(subOrgId, refreshPromise)
		return refreshPromise
	}

	private oauthHost(apiBaseUrl: string): string {
		return apiBaseUrl.replace(/\/$/, "").replace(/^https:\/\/api\./, "https://secure.")
	}

	private async refresh(creds: AdobeSignApiCredentials): Promise<string> {
		const subOrgId = creds.subOrgId!
		const body = new URLSearchParams({
			grant_type: "refresh_token",
			refresh_token: creds.oauthRefreshToken!,
			client_id: creds.oauthClientId,
			client_secret: creds.oauthClientSecret,
		})
		const res = await fetch(`${this.oauthHost(creds.apiBaseUrl)}/oauth/v2/refresh`, {
			method: "POST",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body,
		})
		const parsed = (await res.json().catch(() => null)) as OAuthTokenResponse | null
		if (!res.ok || !parsed?.access_token) {
			throw new Error(
				`Adobe Sign OAuth token refresh failed for sub-org ${subOrgId}: HTTP ${res.status} ${JSON.stringify(parsed)}`
			)
		}

		this.cache.set(subOrgId, {
			accessToken: parsed.access_token,
			expiresAt: Date.now() + Math.max((parsed.expires_in ?? 3600) - 60, 30) * 1000,
		})

		if (parsed.refresh_token && parsed.refresh_token !== creds.oauthRefreshToken) {
			await this.persistRotatedRefreshToken(subOrgId, parsed.refresh_token)
		}

		return parsed.access_token
	}

	private async persistRotatedRefreshToken(subOrgId: string, refreshToken: string): Promise<void> {
		try {
			const encrypted = encryptEnvelopeString(refreshToken, env.DATA_ENCRYPTION_KEY)
			await db
				.update(adobeSignSubOrgCredentials)
				.set({ oauthRefreshTokenEncrypted: encrypted, updatedAt: new Date() })
				.where(eq(adobeSignSubOrgCredentials.subOrgId, subOrgId))
		} catch (err) {
			this.log.warn(
				`Failed to persist rotated Adobe Sign refresh token for sub-org ${subOrgId}: ${
					err instanceof Error ? err.message : String(err)
				}`
			)
		}
	}
}

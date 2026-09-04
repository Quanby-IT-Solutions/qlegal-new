import { Injectable, Logger } from "@nestjs/common"

import { adobeSignConfigured, adobeSignOAuthAppConfigured, env } from "@/config/env.config"

type OAuthTokenResponse = {
	access_token: string
	refresh_token?: string
	token_type?: string
	expires_in?: number
}

/**
 * Adobe Acrobat Sign auth. Prefers OAuth (Adobe's recommended path — see
 * AdobeSignOAuthController for the one-time consent flow that mints the
 * refresh token) and falls back to the static Integration Key bearer token
 * when OAuth isn't fully configured yet (no ADOBE_SIGN_OAUTH_REFRESH_TOKEN).
 *
 * OAuth access tokens are cached in memory and refreshed ~60s before expiry.
 * Concurrent callers awaiting a refresh share one in-flight request rather
 * than each firing their own /oauth/v2/refresh call.
 */
@Injectable()
export class AdobeSignAuthService {
	private readonly log = new Logger(AdobeSignAuthService.name)

	private cachedAccessToken: string | null = null
	private cachedAccessTokenExpiresAt = 0
	private refreshInFlight: Promise<string> | null = null
	/** In-memory only — env still holds the last-known-good value until someone updates it. */
	private currentRefreshToken: string | null = null

	isConfigured(): boolean {
		return adobeSignConfigured()
	}

	/** True once the OAuth app credentials exist, even before a refresh token has been minted. */
	isOAuthAppConfigured(): boolean {
		return adobeSignOAuthAppConfigured()
	}

	private requireBaseUrl(): string {
		const baseUrl = env.ADOBE_SIGN_API_BASE_URL?.trim()
		if (!baseUrl) throw new Error("Adobe Sign is not configured (ADOBE_SIGN_API_BASE_URL missing)")
		return baseUrl.replace(/\/$/, "")
	}

	/** Base URL for the account's API shard, e.g. https://api.sg1.adobesign.com. */
	get baseUrl(): string {
		return this.requireBaseUrl()
	}

	/** e.g. https://api.sg1.adobesign.com -> https://secure.sg1.adobesign.com (OAuth authorize/token host). */
	private get oauthHost(): string {
		return this.requireBaseUrl().replace(/^https:\/\/api\./, "https://secure.")
	}

	private get oauthReady(): boolean {
		return Boolean(
			env.ADOBE_SIGN_OAUTH_CLIENT_ID?.trim() &&
				env.ADOBE_SIGN_OAUTH_CLIENT_SECRET?.trim() &&
				(this.currentRefreshToken ?? env.ADOBE_SIGN_OAUTH_REFRESH_TOKEN?.trim())
		)
	}

	/** Whether authHeaders() will use OAuth (vs the Integration Key fallback) right now. */
	isUsingOAuth(): boolean {
		return this.oauthReady
	}

	async authHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
		if (!this.isConfigured()) {
			throw new Error("Adobe Sign is not configured")
		}

		const token = this.oauthReady ? await this.getOAuthAccessToken() : this.integrationKeyToken()
		return {
			Authorization: `Bearer ${token}`,
			...extra,
		}
	}

	private integrationKeyToken(): string {
		const key = env.ADOBE_SIGN_INTEGRATION_KEY?.trim()
		if (!key) throw new Error("Adobe Sign is not configured (no Integration Key and OAuth not ready)")
		return key
	}

	private async getOAuthAccessToken(): Promise<string> {
		const now = Date.now()
		if (this.cachedAccessToken && now < this.cachedAccessTokenExpiresAt) {
			return this.cachedAccessToken
		}
		if (this.refreshInFlight) return this.refreshInFlight

		this.refreshInFlight = this.refreshAccessToken().finally(() => {
			this.refreshInFlight = null
		})
		return this.refreshInFlight
	}

	private async refreshAccessToken(): Promise<string> {
		const clientId = env.ADOBE_SIGN_OAUTH_CLIENT_ID?.trim()
		const clientSecret = env.ADOBE_SIGN_OAUTH_CLIENT_SECRET?.trim()
		const refreshToken = this.currentRefreshToken ?? env.ADOBE_SIGN_OAUTH_REFRESH_TOKEN?.trim()
		if (!clientId || !clientSecret || !refreshToken) {
			throw new Error("Adobe Sign OAuth is not fully configured (missing client id/secret/refresh token)")
		}

		const body = new URLSearchParams({
			grant_type: "refresh_token",
			refresh_token: refreshToken,
			client_id: clientId,
			client_secret: clientSecret,
		})
		const res = await fetch(`${this.oauthHost}/oauth/v2/refresh`, {
			method: "POST",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body,
		})
		const parsed = (await res.json().catch(() => null)) as OAuthTokenResponse | null
		if (!res.ok || !parsed?.access_token) {
			throw new Error(
				`Adobe Sign OAuth token refresh failed: HTTP ${res.status} ${JSON.stringify(parsed)}`
			)
		}

		this.cachedAccessToken = parsed.access_token
		// Refresh 60s early; Adobe access tokens are typically ~1h (3600s).
		this.cachedAccessTokenExpiresAt = Date.now() + Math.max((parsed.expires_in ?? 3600) - 60, 30) * 1000

		if (parsed.refresh_token && parsed.refresh_token !== refreshToken) {
			this.currentRefreshToken = parsed.refresh_token
			this.log.warn(
				"Adobe Sign rotated the OAuth refresh token. Update ADOBE_SIGN_OAUTH_REFRESH_TOKEN " +
					"and restart — this process will keep working from memory until then, but a " +
					"restart before the env var is updated will fall back to the stale token."
			)
		}

		return parsed.access_token
	}

	/** Authorization-code URL the admin visits once to grant this OAuth app access. */
	buildAuthorizeUrl(args: { redirectUri: string; scope: string; state: string }): string {
		const clientId = env.ADOBE_SIGN_OAUTH_CLIENT_ID?.trim()
		if (!clientId) throw new Error("ADOBE_SIGN_OAUTH_CLIENT_ID is not set")
		const params = new URLSearchParams({
			redirect_uri: args.redirectUri,
			response_type: "code",
			client_id: clientId,
			scope: args.scope,
			state: args.state,
		})
		return `${this.oauthHost}/public/oauth/v2?${params.toString()}`
	}

	/** Exchanges the one-time authorization code for the initial access + refresh token pair. */
	async exchangeAuthorizationCode(args: { code: string; redirectUri: string }): Promise<OAuthTokenResponse> {
		const clientId = env.ADOBE_SIGN_OAUTH_CLIENT_ID?.trim()
		const clientSecret = env.ADOBE_SIGN_OAUTH_CLIENT_SECRET?.trim()
		if (!clientId || !clientSecret) {
			throw new Error("Adobe Sign OAuth app is not configured (missing client id/secret)")
		}

		const body = new URLSearchParams({
			grant_type: "authorization_code",
			code: args.code,
			client_id: clientId,
			client_secret: clientSecret,
			redirect_uri: args.redirectUri,
		})
		const res = await fetch(`${this.oauthHost}/oauth/v2/token`, {
			method: "POST",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body,
		})
		const parsed = (await res.json().catch(() => null)) as OAuthTokenResponse | null
		if (!res.ok || !parsed?.access_token || !parsed.refresh_token) {
			throw new Error(
				`Adobe Sign OAuth code exchange failed: HTTP ${res.status} ${JSON.stringify(parsed)}`
			)
		}

		this.cachedAccessToken = parsed.access_token
		this.cachedAccessTokenExpiresAt = Date.now() + Math.max((parsed.expires_in ?? 3600) - 60, 30) * 1000
		this.currentRefreshToken = parsed.refresh_token

		return parsed
	}
}

/**
 * Sign in with Apple (App Store Guideline 4.8).
 *
 * Off unless `APPLE_CLIENT_ID` and `APPLE_CLIENT_SECRET` are both set, exactly like Google:
 * a backend without them answers `PROVIDER_NOT_FOUND` and the mobile app says so honestly.
 *
 * `APPLE_CLIENT_SECRET` is **not a static key**. Apple wants an ES256 JWT signed with the
 * Sign in with Apple private key (.p8), valid for at most six months. Generate it outside the
 * repo and rotate it; never commit the key or the JWT.
 */

/** The iOS app's bundle id. Apple puts it in the `aud` of identity tokens minted on-device. */
export const APPLE_APP_BUNDLE_IDENTIFIER = "com.quanbyit.qlegal"

export const APPLE_ORIGIN = "https://appleid.apple.com"
export const APPLE_TOKEN_URL = `${APPLE_ORIGIN}/auth/token`
export const APPLE_REVOKE_URL = `${APPLE_ORIGIN}/auth/revoke`

const PLACEHOLDER_MARKERS = ["your-", "placeholder", "example", "change_me", "todo"] as const

export type AppleOAuthCredentials = { clientId: string; clientSecret: string }

function isPlaceholder(value: string): boolean {
	const normalized = value.trim().toLowerCase()
	return PLACEHOLDER_MARKERS.some(marker => normalized.includes(marker))
}

/** The Apple credentials, or null when either is missing or still a template placeholder. */
export function resolveAppleOAuthCredentials(env: {
	APPLE_CLIENT_ID?: string
	APPLE_CLIENT_SECRET?: string
}): AppleOAuthCredentials | null {
	const clientId = env.APPLE_CLIENT_ID?.trim()
	const clientSecret = env.APPLE_CLIENT_SECRET?.trim()

	if (!clientId || !clientSecret) return null
	if (isPlaceholder(clientId) || isPlaceholder(clientSecret)) return null

	return { clientId, clientSecret }
}

/** The Better Auth `socialProviders.apple` entry. */
export function buildAppleProviderConfig(credentials: AppleOAuthCredentials) {
	return {
		clientId: credentials.clientId,
		clientSecret: credentials.clientSecret,
		appBundleIdentifier: APPLE_APP_BUNDLE_IDENTIFIER,
	}
}

/** Origins Better Auth must trust: Apple's callback is a cross-site `form_post`. */
export function appleTrustedOrigins(credentials: AppleOAuthCredentials | null): string[] {
	return credentials ? [APPLE_ORIGIN] : []
}

export type AppleRevokeResult = { revoked: true } | { revoked: false; reason: string }

/**
 * Revokes an Apple token (https://developer.apple.com/documentation/sign_in_with_apple/revoke_tokens).
 *
 * Never throws and never reports the token, secret or response body: the caller logs
 * `reason`, which is a status code or an error class only.
 */
export async function revokeAppleToken(
	input: { token: string; tokenTypeHint: "refresh_token" | "access_token" } & AppleOAuthCredentials,
	fetchImpl: typeof fetch = fetch
): Promise<AppleRevokeResult> {
	try {
		const response = await fetchImpl(APPLE_REVOKE_URL, {
			method: "POST",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body: new URLSearchParams({
				client_id: input.clientId,
				client_secret: input.clientSecret,
				token: input.token,
				token_type_hint: input.tokenTypeHint,
			}).toString(),
		})
		return response.ok ? { revoked: true } : { revoked: false, reason: `HTTP ${response.status}` }
	} catch (error) {
		return { revoked: false, reason: error instanceof Error ? error.name : "unknown error" }
	}
}

export type AppleCodeExchangeResult =
	| { ok: true; refreshToken: string; subject: string; audience: string }
	| { ok: false; reason: string }

/**
 * Exchanges Apple's one-time authorization code for tokens
 * (https://developer.apple.com/documentation/sign_in_with_apple/generate_and_validate_tokens).
 *
 * `client_id` is the app bundle id: a code minted on-device belongs to it. Returns the refresh
 * token plus the `sub` and `aud` of the returned id_token (read without signature check: it
 * arrives straight from Apple over TLS, in answer to a request authenticated by our secret) so
 * the caller can verify whose grant it is. Stores nothing, never throws, and never reports the
 * code, tokens, secret or response body: `reason` is a status code or an error class only.
 */
export async function exchangeAppleAuthorizationCode(
	input: { code: string; clientSecret: string },
	fetchImpl: typeof fetch = fetch
): Promise<AppleCodeExchangeResult> {
	try {
		const response = await fetchImpl(APPLE_TOKEN_URL, {
			method: "POST",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body: new URLSearchParams({
				client_id: APPLE_APP_BUNDLE_IDENTIFIER,
				client_secret: input.clientSecret,
				code: input.code,
				grant_type: "authorization_code",
			}).toString(),
		})
		if (!response.ok) return { ok: false, reason: `HTTP ${response.status}` }

		const body = (await response.json()) as { refresh_token?: unknown; id_token?: unknown }
		if (typeof body.refresh_token !== "string" || !body.refresh_token)
			return { ok: false, reason: "no refresh token" }
		if (typeof body.id_token !== "string") return { ok: false, reason: "no id token" }

		const claims = decodeJwtClaims(body.id_token)
		const audience = typeof claims?.aud === "string" ? claims.aud : ""
		if (typeof claims?.sub !== "string" || !claims.sub || !audience)
			return { ok: false, reason: "unreadable id token" }

		return { ok: true, refreshToken: body.refresh_token, subject: claims.sub, audience }
	} catch (error) {
		return { ok: false, reason: error instanceof Error ? error.name : "unknown error" }
	}
}

function decodeJwtClaims(jwt: string): { sub?: unknown; aud?: unknown } | null {
	try {
		const payload = jwt.split(".")[1]
		if (!payload) return null
		return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"))
	} catch {
		return null
	}
}

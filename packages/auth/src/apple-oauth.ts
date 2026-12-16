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

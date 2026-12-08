/**
 * Partner front doors an account can be registered through.
 *
 * The web page sends {@link SIGNUP_CHANNEL_HEADER} on its own `POST /sign-up/email`, and the
 * `user.create` hook records the value on the new row (`users.signup_channel`). A Google sign-up
 * started on a partner page carries the channel in Better Auth's OAuth state instead
 * ({@link signupChannelFromOAuthState}). Either way it is read only
 * while the account is being created, so nothing a user sends later (a sign-in, a profile edit)
 * can add or change it.
 */

/** Request header the partner pages set on their sign-up. Must match the web constant. */
export const SIGNUP_CHANNEL_HEADER = "x-qlegal-signup-channel"

/** Registered on the JuanNotario page (the JuanPay QR, `/juannotaryo`). */
export const JUANNOTARYO_SIGNUP_CHANNEL = "juannotaryo"

/** Registered on the PRC page (the PRC QR, `/prc`). */
export const PRC_SIGNUP_CHANNEL = "prc"

/** Registered on the DFA page (the DFA QR, `/dfa`). */
export const DFA_SIGNUP_CHANNEL = "dfa"

export type SignupChannel =
	| typeof JUANNOTARYO_SIGNUP_CHANNEL
	| typeof PRC_SIGNUP_CHANNEL
	| typeof DFA_SIGNUP_CHANNEL

const SIGNUP_CHANNELS: readonly SignupChannel[] = [
	JUANNOTARYO_SIGNUP_CHANNEL,
	PRC_SIGNUP_CHANNEL,
	DFA_SIGNUP_CHANNEL,
]

/** Only the email/password sign-up (see `signupChannelFromRequest`). */
const TAGGABLE_PATHS = new Set(["/sign-up/email"])

/**
 * Key inside Better Auth's OAuth state (`additionalData` on `POST /sign-in/social`) that carries
 * the channel a Google sign-in started from. Better Auth writes the state when the flow starts
 * and reads it back on the provider callback, so it survives the round trip to Google.
 */
export const OAUTH_SIGNUP_CHANNEL_STATE_KEY = "signupChannel"

/** Google's provider callback, where a new Google account is created. */
function isGoogleCallbackPath(path: string, providerId: string | undefined): boolean {
	return path === "/callback/google" || (path === "/callback/:id" && providerId === "google")
}


/**
 * The channel a `user.create` should record, or null. Unknown values and every path other than
 * the email sign-up are ignored rather than stored.
 */
export function signupChannelFromRequest(
	context: { path?: string | null; headers?: Headers | null } | null | undefined
): SignupChannel | null {
	if (!context?.path || !TAGGABLE_PATHS.has(context.path)) return null
	return parseSignupChannel(context.headers?.get(SIGNUP_CHANNEL_HEADER))
}

function parseSignupChannel(raw: unknown): SignupChannel | null {
	if (typeof raw !== "string") return null
	const value = raw.trim().toLowerCase()
	return SIGNUP_CHANNELS.find(channel => channel === value) ?? null
}

/**
 * The channel a Google sign-up should record, from the OAuth state Better Auth kept for this
 * callback, or null. Only the Google callback counts, and `user.create` only runs for a new
 * account, so signing in with Google to an existing account never adds or changes the tag.
 */
export function signupChannelFromOAuthState(
	context: { path?: string | null; params?: { id?: string } | null } | null | undefined,
	oauthState: unknown
): SignupChannel | null {
	if (!context?.path || !isGoogleCallbackPath(context.path, context.params?.id)) return null
	if (!oauthState || typeof oauthState !== "object") return null
	return parseSignupChannel((oauthState as Record<string, unknown>)[OAUTH_SIGNUP_CHANNEL_STATE_KEY])
}

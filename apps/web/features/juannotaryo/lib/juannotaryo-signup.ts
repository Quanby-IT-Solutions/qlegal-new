/**
 * The JuanNotario front door (`/juannotaryo`, the JuanPay QR).
 *
 * An account created on that page sends {@link SIGNUP_CHANNEL_HEADER} with its own sign-up
 * request, and the server records it on the user (`users.signup_channel`) while creating the
 * account. Nothing else sets it: signing in there later, or any other request, cannot.
 */

/** Must match `SIGNUP_CHANNEL_HEADER` in `@repo/auth` (server-only package). */
export const SIGNUP_CHANNEL_HEADER = "x-qlegal-signup-channel"

/** Must match `JUANNOTARYO_SIGNUP_CHANNEL` in `@repo/auth`. */
export const JUANNOTARYO_SIGNUP_CHANNEL = "juannotaryo"

export type SignupChannel = typeof JUANNOTARYO_SIGNUP_CHANNEL

/** Public path of the JuanNotario website, and what the QR code encodes on the live domain. */
export const JUANNOTARYO_PATH = "/juannotaryo"

/**
 * Sign-up request headers: the partner referral (if any) plus the channel (if any).
 * Undefined when there is nothing to send, so a normal sign-up is sent exactly as before.
 */
export function signUpRequestHeaders(
	partner: { headers: Record<string, string> } | undefined,
	channel: SignupChannel | undefined
): { headers: Record<string, string> } | undefined {
	const headers: Record<string, string> = { ...(partner?.headers ?? {}) }
	if (channel) headers[SIGNUP_CHANNEL_HEADER] = channel
	return Object.keys(headers).length > 0 ? { headers } : undefined
}

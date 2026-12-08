/**
 * The partner front doors: JuanNotario (`/juannotaryo`, the JuanPay QR), PRC Notaryo (`/prc`,
 * the PRC QR) and DFA Notaryo (`/dfa`, the DFA QR).
 *
 * An account created on one of those pages sends {@link SIGNUP_CHANNEL_HEADER} with its own sign-up
 * request, and the server records it on the user (`users.signup_channel`) while creating the
 * account. Nothing else sets it: signing in there later, or any other request, cannot.
 */

/** Must match `SIGNUP_CHANNEL_HEADER` in `@repo/auth` (server-only package). */
export const SIGNUP_CHANNEL_HEADER = "x-qlegal-signup-channel"

/** Must match `JUANNOTARYO_SIGNUP_CHANNEL` in `@repo/auth`. */
export const JUANNOTARYO_SIGNUP_CHANNEL = "juannotaryo"

/** Must match `PRC_SIGNUP_CHANNEL` in `@repo/auth`. */
export const PRC_SIGNUP_CHANNEL = "prc"

/** Must match `DFA_SIGNUP_CHANNEL` in `@repo/auth`. */
export const DFA_SIGNUP_CHANNEL = "dfa"

export type SignupChannel =
	| typeof JUANNOTARYO_SIGNUP_CHANNEL
	| typeof PRC_SIGNUP_CHANNEL
	| typeof DFA_SIGNUP_CHANNEL

/** Public path of the JuanNotario website, and what the QR code encodes on the live domain. */
export const JUANNOTARYO_PATH = "/juannotaryo"

/** Public path of the PRC Notaryo website, and what the PRC QR code encodes on the live domain. */
export const PRC_PATH = "/prc"

/** Public path of the DFA Notaryo website, and what the DFA QR code encodes on the live domain. */
export const DFA_PATH = "/dfa"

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

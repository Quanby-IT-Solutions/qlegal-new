/**
 * Partner front doors an account can be registered through.
 *
 * The web page sends {@link SIGNUP_CHANNEL_HEADER} on its own `POST /sign-up/email`, and the
 * `user.create` hook records the value on the new row (`users.signup_channel`). It is read only
 * while the account is being created, so nothing a user sends later (a sign-in, a profile edit)
 * can add or change it.
 */

/** Request header the partner pages set on their sign-up. Must match the web constant. */
export const SIGNUP_CHANNEL_HEADER = "x-qlegal-signup-channel"

/** Registered on the JuanNotario page (the JuanPay QR, `/juannotaryo`). */
export const JUANNOTARYO_SIGNUP_CHANNEL = "juannotaryo"

/** Registered on the PRC Notaryo page (the PRC QR, `/prc`). */
export const PRC_SIGNUP_CHANNEL = "prc"

/** Registered on the DFA Notaryo page (the DFA QR, `/dfa`). */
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

/** Only the email/password sign-up. Google, email OTP and admin-created users are never tagged. */
const TAGGABLE_PATHS = new Set(["/sign-up/email"])

/**
 * The channel a `user.create` should record, or null. Unknown values and every path other than
 * the email sign-up are ignored rather than stored.
 */
export function signupChannelFromRequest(
	context: { path?: string | null; headers?: Headers | null } | null | undefined
): SignupChannel | null {
	if (!context?.path || !TAGGABLE_PATHS.has(context.path)) return null
	const raw = context.headers?.get(SIGNUP_CHANNEL_HEADER)?.trim().toLowerCase()
	if (!raw) return null
	return SIGNUP_CHANNELS.find(channel => channel === raw) ?? null
}

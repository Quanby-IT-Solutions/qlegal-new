/**
 * PAL-111: which new accounts start with `emailVerified: false`.
 *
 * Every account is created verified (the global `EmailVerifiedGuard` then lets it through).
 * The one exception is an email/password sign-up that the phone app marks with
 * `X-Qlegal-Client: mobile`: the phone verifies the address with a code right after sign-up
 * and lets the user skip it, so an account that skips must stay unverified.
 *
 * The header is not a credential. Sending it can only make the caller's OWN new account
 * start unverified (less access, never more), so spoofing it gains nothing.
 */
export const CLIENT_KIND_HEADER = "x-qlegal-client"
export const CLIENT_KIND_MOBILE = "mobile"
export const EMAIL_SIGN_UP_PATH = "/sign-up/email"

type EndpointContextLike = {
	path?: string
	headers?: Headers
	request?: { headers?: Headers }
}

/** True only for an email/password sign-up request the phone app identified itself on. */
export function isMobileEmailSignUp(context: EndpointContextLike | null | undefined): boolean {
	if (!context || context.path !== EMAIL_SIGN_UP_PATH) return false
	const headers = context.headers ?? context.request?.headers
	const value = headers?.get?.(CLIENT_KIND_HEADER)?.trim().toLowerCase()
	return value === CLIENT_KIND_MOBILE
}

/** The `emailVerified` a newly created user row is stamped with. */
export function resolveNewUserEmailVerified(
	context: EndpointContextLike | null | undefined
): boolean {
	return !isMobileEmailSignUp(context)
}

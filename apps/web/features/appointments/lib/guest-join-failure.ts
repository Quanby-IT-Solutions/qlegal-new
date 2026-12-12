import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

/**
 * What the guest meeting page does after `issueGuestJoinToken` fails.
 *
 * A FORBIDDEN answer (lobby gate such as `identity_required`, or location not on file) will not
 * change by asking again, so the page stays on the error with a manual retry. Auto-joining again
 * would loop: the prejoin steps pass instantly from cached state and the server refuses again.
 *
 * A network-level fetch failure (including Sentry-enhanced `Failed to fetch (host)`) is also
 * manual-retry only: the lobby checks already passed, so reopening them or auto-looping is wrong.
 */
export interface GuestJoinFailureOutcome {
	/** `true` keeps the prejoin checks closed so the error screen (with Retry) stays up. */
	prejoinReady: boolean
	/**
	 * Location must be verified again before the next join when `false`.
	 * Network failures keep `true` so Retry does not wipe a passed location check.
	 */
	geoOk: boolean
	/** `true` keeps the one-attempt guard set so no effect auto-joins until a manual retry. */
	keepAttemptGuard: boolean
}

/** Shown when the join-token request never gets a usable HTTP response. */
export const GUEST_JOIN_NETWORK_ERROR_MESSAGE =
	"Could not open the meeting — check your connection and tap Retry."

/**
 * Chromium / WebKit / Firefox network TypeErrors, including Sentry's
 * `enhanceFetchErrorMessages` host suffix: `Failed to fetch (stg-….quanbyit.com)`.
 */
const GUEST_JOIN_NETWORK_MESSAGE =
	/^(Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.|fetch failed|ECONNREFUSED|NetworkError)(\s*\([^)]*\))?$/i

export function isGuestJoinRejected(error: unknown): boolean {
	if (!error || typeof error !== "object") return false
	const record = error as Record<string, unknown>
	if (record.code === "FORBIDDEN" || record.status === 403) return true
	const data = record.data
	if (data && typeof data === "object") {
		const nested = data as Record<string, unknown>
		if (nested.code === "FORBIDDEN" || nested.status === 403) return true
	}
	return false
}

/** True when the browser never got a usable response for `issueGuestJoinToken`. */
export function isGuestJoinNetworkError(error: unknown): boolean {
	const message = getOrpcMutationErrorMessage(error, "").trim()
	if (!message) return false
	if (GUEST_JOIN_NETWORK_MESSAGE.test(message)) return true
	return /fetch failed|ECONNREFUSED|Failed to fetch|Load failed|NetworkError/i.test(message)
}

/** Prefer a clear guest join copy for network failures; otherwise pass through oRPC text. */
export function guestJoinErrorMessage(
	error: unknown,
	fallback = "Could not join the meeting. Ask the notary to confirm the session is live."
): string {
	if (isGuestJoinNetworkError(error)) return GUEST_JOIN_NETWORK_ERROR_MESSAGE
	return getOrpcMutationErrorMessage(error, fallback)
}

/** Server code when a guest invite link is used by an account that is not the invitee. */
export const GUEST_INVITE_ACCOUNT_MISMATCH_CODE = "GUEST_INVITE_ACCOUNT_MISMATCH"

/** True when the join was refused because the signed-in account is not the invited email. */
export function isGuestInviteAccountMismatch(error: unknown): boolean {
	if (!error || typeof error !== "object") return false
	const data = (error as Record<string, unknown>).data
	if (!data || typeof data !== "object") return false
	return (data as Record<string, unknown>).code === GUEST_INVITE_ACCOUNT_MISMATCH_CODE
}

export function guestJoinFailureOutcome(error: unknown): GuestJoinFailureOutcome {
	if (isGuestJoinRejected(error)) {
		return { prejoinReady: true, geoOk: false, keepAttemptGuard: true }
	}
	if (isGuestJoinNetworkError(error)) {
		// Stay on the connection/error shell with Retry; do not remount prejoin (wipes media/location).
		return { prejoinReady: true, geoOk: true, keepAttemptGuard: true }
	}
	return { prejoinReady: false, geoOk: false, keepAttemptGuard: false }
}

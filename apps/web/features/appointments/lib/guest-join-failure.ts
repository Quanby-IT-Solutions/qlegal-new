/**
 * What the guest meeting page does after `issueGuestJoinToken` fails.
 *
 * A FORBIDDEN answer (lobby gate such as `identity_required`, or location not on file) will not
 * change by asking again, so the page stays on the error with a manual retry. Auto-joining again
 * would loop: the prejoin steps pass instantly from cached state and the server refuses again.
 */
export interface GuestJoinFailureOutcome {
	/** `true` keeps the prejoin checks closed so the error screen (with Retry) stays up. */
	prejoinReady: boolean
	/** Location must be verified again by a fresh location check before the next join. */
	geoOk: false
	/** `true` keeps the one-attempt guard set so no effect auto-joins until a manual retry. */
	keepAttemptGuard: boolean
}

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
	return { prejoinReady: false, geoOk: false, keepAttemptGuard: false }
}

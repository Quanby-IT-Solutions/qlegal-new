/** Matches `CLIENT_CANCELLATION_FEE_PHP` from @repo/contracts (kept local for unit tests). */
export const CLIENT_NO_SHOW_FEE_PHP = 50 as const

export const CLIENT_NO_SHOW_FEE_TRIGGER = "client_no_show" as const

/** Matches `CLIENT_NO_SHOW_CANCEL_REASON` from @repo/contracts (kept local for unit tests). */
export const CLIENT_NO_SHOW_CANCEL_REASON =
	"Client unresponsive (no-show after session start)" as const

export const HYBRID_CLIENT_NO_SHOW_UNAVAILABLE_REASON =
	"Client no-show cancel is not available for hybrid sessions. The client may appear in person instead of joining the video room, so end the session instead." as const

/**
 * Hybrid sessions never bill the client no-show fee: the booking client may appear in person
 * (IEN) and never join the video room. Remote / in-person (and unknown) modes are unchanged.
 */
export function clientNoShowFeeApplies(input: {
	sessionMode: string | null | undefined
}): boolean {
	return input.sessionMode !== "hybrid"
}

/** Why the ENP client no-show cancel is refused for this appointment, or null when allowed. */
export function clientNoShowCancelBlockedReason(input: {
	sessionMode: string | null | undefined
}): string | null {
	return clientNoShowFeeApplies(input) ? null : HYBRID_CLIENT_NO_SHOW_UNAVAILABLE_REASON
}

/** Split a held meeting payment into wallet credit + no-show fee (₱50, capped by paid amount). */
export function allocateNoShowFeeFromPaymentPhp(
	paidPhp: number,
	feeCapPhp: number = CLIENT_NO_SHOW_FEE_PHP
): {
	feePhp: number
	creditPhp: number
} {
	const paid = Math.max(0, Math.floor(paidPhp))
	const feePhp = Math.min(Math.max(0, Math.floor(feeCapPhp)), paid)
	return { feePhp, creditPhp: paid - feePhp }
}

/** Matches `CLIENT_CANCELLATION_FEE_PHP` from @repo/contracts (kept local for unit tests). */
export const CLIENT_NO_SHOW_FEE_PHP = 75 as const

export const CLIENT_NO_SHOW_FEE_TRIGGER = "client_no_show" as const

/** Matches `CLIENT_NO_SHOW_CANCEL_REASON` from @repo/contracts (kept local for unit tests). */
export const CLIENT_NO_SHOW_CANCEL_REASON =
	"Client unresponsive (no-show after session start)" as const

/** Split a held meeting payment into wallet credit + no-show fee (₱75, capped by paid amount). */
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

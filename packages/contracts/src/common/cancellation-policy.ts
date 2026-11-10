/** Qredits debited when an ENP cancels a transaction entirely. One Qredit is PHP 50. */
export const ENP_FULL_CANCELLATION_TOKENS = 1

export const ENP_FULL_CANCELLATION_ENTRY_TYPE = "enp_full_cancellation" as const

/** Client-facing. The platform does not decide the notarial act fee. */
export const CLIENT_CANCELLATION_POLICY =
	"The platform fee and EDST are non-refundable. Any refund of the notarial act fee is between you and the ENP. The platform does not decide or issue that refund."

/** Same rule, for terms, FAQ, and notices that are not speaking to the client as "you". */
export const CLIENT_CANCELLATION_POLICY_THIRD_PERSON =
	"The platform fee and EDST are non-refundable. Any refund of the notarial act fee is between the client and the ENP. The platform does not decide or issue that refund."

/** Shown to the ENP before a full cancellation debits the wallet. */
export const ENP_FULL_CANCELLATION_POLICY =
	"Cancelling this transaction entirely debits 1 Qredit (PHP 50) from your Qredit wallet. That Qredit is non-refundable. Reschedule instead if you will continue with this client. Rescheduling has no Qredit charge."

export const ENP_FULL_CANCELLATION_INSUFFICIENT_QREDITS =
	"Cancelling this transaction requires 1 Qredit (PHP 50) in your Qredit wallet. Add Qredits, or reschedule instead. Rescheduling has no Qredit charge. The appointment was not cancelled."

export const ENP_FULL_CANCELLATION_POSTPAID_LIMIT =
	"Cancelling this transaction would pass your postpaid Qredit limit. Buy Qredits or pay your open statement, then try again. Rescheduling has no Qredit charge. The appointment was not cancelled."

/**
 * Only an explicit ENP full cancellation debits a Qredit.
 * Client cancellation and reschedule do not.
 */
export function shouldChargeEnpFullCancellation(input: {
	cancelledBy: "enp" | "client"
	kind: "cancel" | "reschedule"
}): boolean {
	return input.cancelledBy === "enp" && input.kind === "cancel"
}

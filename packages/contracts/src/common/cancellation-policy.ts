/** Qredits debited when an ENP cancels a transaction entirely. One Qredit is PHP 50. */
export const ENP_FULL_CANCELLATION_TOKENS = 1

export const ENP_FULL_CANCELLATION_ENTRY_TYPE = "enp_full_cancellation" as const

/** Client-facing. Applies after payment, before or after the session starts. */
export const CLIENT_CANCELLATION_POLICY =
	"After payment, whether or not the session has started, the platform fee and Electronic Documentary Stamp Tax (EDST) are non-refundable. That includes leaving after an outage in the middle of a session. Any reschedule, refund, or no refund of the notarial act fee or consultation fee is between you and the ENP or lawyer. The platform does not decide or issue that refund."

export const CLIENT_CANCEL_BEFORE_PAYMENT =
	"You can cancel before payment with no charge."

/** Same rule, for terms, FAQ, and notices that are not speaking to the client as "you". */
export const CLIENT_CANCELLATION_POLICY_THIRD_PERSON =
	"Before payment, the client may cancel with no charge. After payment, whether or not the session has started, the platform fee and Electronic Documentary Stamp Tax (EDST) are non-refundable. That includes the client leaving after an outage in the middle of a session. Any reschedule, refund, or no refund of the notarial act fee or consultation fee is between the client and the ENP or lawyer. The platform does not decide or issue that refund."

/** Shown to the ENP before a full cancellation debits the wallet. */
export const ENP_FULL_CANCELLATION_POLICY =
	"Cancelling this transaction entirely debits 1 Qredit (PHP 50) from your Qredit wallet. That Qredit is non-refundable. Reschedule instead if you will continue with this client. Rescheduling also debits 1 Qredit (PHP 50) from your Qredit wallet. That Qredit is non-refundable. The client pays nothing when you reschedule."

export const ENP_RESCHEDULE_POLICY =
	"Rescheduling debits 1 Qredit (PHP 50) from your Qredit wallet. That Qredit is non-refundable. The client pays nothing."

export const CLIENT_RESCHEDULE_AFTER_PAYMENT_POLICY =
	"After payment, rescheduling costs 1 Qredit (PHP 50), paid when you choose the new time. That Qredit is non-refundable. Your ENP or lawyer is not charged."

/** Checkout prompt. The schedule changes only after this payment succeeds. */
export const CLIENT_RESCHEDULE_CHECKOUT_MESSAGE =
	"Pay 1 Qredit (PHP 50) to confirm this reschedule. The new time is saved after that payment. Your ENP or lawyer is not charged."

export const CLIENT_RESCHEDULE_BEFORE_PAYMENT =
	"Before payment, you can move this schedule with no charge."

export const ENP_FULL_CANCELLATION_INSUFFICIENT_QREDITS =
	"Cancelling this transaction requires 1 Qredit (PHP 50) in your Qredit wallet. Add Qredits, or reschedule instead. A reschedule also debits 1 Qredit. The appointment was not cancelled."

export const ENP_FULL_CANCELLATION_POSTPAID_LIMIT =
	"Cancelling this transaction would pass your postpaid Qredit limit. Buy Qredits or pay your open statement, then try again. The appointment was not cancelled."

/** PHP the client pays to reschedule after the session payment has succeeded. */
export const CLIENT_RESCHEDULE_FEE_PHP = 50

export const ENP_RESCHEDULE_ENTRY_TYPE = "enp_reschedule" as const

export const ENP_RESCHEDULE_INSUFFICIENT_QREDITS =
	"Rescheduling debits 1 Qredit (PHP 50) from your Qredit wallet. That Qredit is non-refundable. Add Qredits, then try again. The schedule was not changed."

export const ENP_RESCHEDULE_POSTPAID_LIMIT =
	"This reschedule would pass your postpaid Qredit limit. Buy Qredits or pay your open statement, then try again. The schedule was not changed."

export const CLIENT_RESCHEDULE_ENP_CANNOT_COVER =
	"This reschedule debits 1 Qredit (PHP 50) from your ENP or lawyer. Their Qredit wallet cannot cover it, so the new time was not saved and you were not charged."

/**
 * Only an explicit ENP full cancellation uses the cancellation debit.
 * Reschedules use a separate 1 Qredit debit.
 */
export function shouldChargeEnpFullCancellation(input: {
	cancelledBy: "enp" | "client"
	kind: "cancel" | "reschedule"
}): boolean {
	return input.cancelledBy === "enp" && input.kind === "cancel"
}

/** A succeeded session payment means the client already paid. */
export function clientRescheduleRequiresFee(hasSucceededSessionPayment: boolean): boolean {
	return hasSucceededSessionPayment
}

/** Every ENP or lawyer reschedule debits 1 Qredit. The client pays nothing. */
export function enpRescheduleDebitsQredit(input: { changed: boolean }): boolean {
	return input.changed
}

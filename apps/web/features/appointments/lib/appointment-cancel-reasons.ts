/**
 * Re-export shared cancel/decline reason presets from @repo/contracts.
 * Prefer importing from @repo/contracts in new code.
 */
export {
	APPOINTMENT_CANCEL_REASON_OTHER as CLIENT_CANCEL_REASON_OTHER,
	CLIENT_CANCEL_REASON_OPTIONS,
	ENP_CANCEL_REASON_OPTIONS,
	ENP_DECLINE_REASON_OPTIONS,
	normalizeAppointmentCancelReasonCode,
	resolveAppointmentCancelReason,
} from "@repo/contracts"

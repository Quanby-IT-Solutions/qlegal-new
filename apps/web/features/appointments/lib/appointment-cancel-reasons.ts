/**
 * Re-export shared cancel/decline reason presets from @repo/contracts.
 * Prefer importing from @repo/contracts in new code.
 */
export {
	APPOINTMENT_CANCEL_REASON_OTHER as CLIENT_CANCEL_REASON_OTHER,
	CLIENT_CANCEL_REASON_OPTIONS,
	CONFIRM_CANCEL_REASON_OPTIONS,
	confirmCancelReasonOptionsFor,
	confirmedScheduleConflictReason,
	ENP_CANCEL_REASON_OPTIONS,
	ENP_CONFIRM_CANCEL_REASON_OPTIONS,
	ENP_DECLINE_REASON_OPTIONS,
	normalizeAppointmentCancelReasonCode,
	normalizePersistedCancelReasonCode,
	resolveAppointmentCancelReason,
	resolveConfirmedCancellationReason,
	showsGenericOtherCancellationNote,
	validAppointmentCancellationReason,
	validConfirmedCancellationReason,
	validLegacyEnpCancellationReason,
} from "@repo/contracts"

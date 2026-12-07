import type { Appointment } from "@repo/contracts"

import { isClientEndedAppointmentComplete } from "@/features/notary-directory/lib/client-transaction-rows"

import { appointmentStatusDisplayLabel } from "./labels"

export const COMPLETED_STATUS_LABEL = "Completed"

/** Soft green chip for a finished (completed) transaction, on top of the outline badge. */
export const COMPLETED_STATUS_BADGE_CLASSNAME =
	"border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100"

type CompletionInput = Pick<Appointment, "status" | "appointmentPurpose" | "enbSigningStatus">

/**
 * An appointment is Completed once its session has ended AND the work is finished: a
 * consultation, a linked upload that is notarization-complete (the notarized document is
 * published), or a signed notarial book. An ended session that is still waiting on the
 * notarized document stays "Ended".
 *
 * Same rule the client's Transactions list uses for its Completed status.
 */
export function isAppointmentCompleted(
	appointment: CompletionInput,
	opts?: { notarizationComplete?: boolean | null }
): boolean {
	return appointment.status === "ended" && isClientEndedAppointmentComplete(appointment, opts)
}

/** The status badge text for an appointment page: "Completed" for finished work, else the booking status. */
export function appointmentCompletedDisplayLabel(
	appointment: CompletionInput & Pick<Appointment, "rescheduledAt" | "canStart">,
	opts?: { notarizationComplete?: boolean | null }
): string {
	return isAppointmentCompleted(appointment, opts)
		? COMPLETED_STATUS_LABEL
		: appointmentStatusDisplayLabel(appointment)
}

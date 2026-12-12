/**
 * RON-209: the originating ENP can hand a paid Certified True Copy to QuickSign by hand when the
 * automatic handoff after payment stalled. These are the reasons it cannot, in the ENP's words.
 */
export type CtcStartCertificationRow = {
	ctcStage: string | null
	status: string
	quoteAppointmentId: string | null
	activeQuicksignProjectId: string | null
}

export type CtcStartCertificationDecision =
	| { kind: "already_started" }
	/** `confirmAppointment`: Paid / Ready already proved the payment, so a quote shell still
	 * waiting on confirmation is confirmed first. */
	| { kind: "start"; confirmAppointment: boolean }
	| { kind: "blocked"; message: string }

export const CTC_START_NOT_CTC_MESSAGE = "This request is not a Certified True Copy."
export const CTC_START_NOT_PAID_MESSAGE =
	"Payment must be confirmed before you can certify this copy."
export const CTC_START_NO_QUOTE_MESSAGE =
	"This Certified True Copy has no quote appointment. Send the quote again."
export const CTC_START_HANDOFF_FAILED_MESSAGE =
	"Certification could not start yet. Refresh the page and try again in a minute."
export const ctcStartAppointmentInactiveMessage = (status: string) =>
	`The quote appointment is ${status.replaceAll("_", " ")}, so certification cannot start. Contact support to reopen it.`

export function decideCtcStartCertification(
	row: CtcStartCertificationRow,
	appointmentStatus: string | null
): CtcStartCertificationDecision {
	if (!row.ctcStage) return { kind: "blocked", message: CTC_START_NOT_CTC_MESSAGE }
	if (row.status === "approved" && row.activeQuicksignProjectId) return { kind: "already_started" }
	if (row.ctcStage !== "paid_ready" || row.status !== "quote_sent") {
		return { kind: "blocked", message: CTC_START_NOT_PAID_MESSAGE }
	}
	if (!row.quoteAppointmentId || !appointmentStatus) {
		return { kind: "blocked", message: CTC_START_NO_QUOTE_MESSAGE }
	}
	if (appointmentStatus === "quote_sent") return { kind: "start", confirmAppointment: true }
	if (appointmentStatus !== "confirmed") {
		return { kind: "blocked", message: ctcStartAppointmentInactiveMessage(appointmentStatus) }
	}
	return { kind: "start", confirmAppointment: false }
}

import type { Appointment } from "@repo/contracts"

export type ClientCancelToastCopy = {
	title: string
	description: string
	actionLabel: string
}

export type ClientSessionReadyToastCopy = {
	title: string
	description: string
	actionLabel: "Join Session" | "Proceed to Signing"
}

/** True when the client likely paid for this booking (online / quoted amount). */
export function appointmentLooksPaidForClient(
	appointment: Pick<
		Appointment,
		"quoteTotalPhp" | "bookingPaymentMethod" | "releasedPaymentCredit" | "refundRequestStatus"
	>
): boolean {
	if (appointment.refundRequestStatus) return true
	if (appointment.bookingPaymentMethod === "online") return true
	if (appointment.releasedPaymentCredit != null) return true
	return typeof appointment.quoteTotalPhp === "number" && appointment.quoteTotalPhp > 0
}

/**
 * Client-facing toast when an appointment is cancelled (especially by the ENP).
 * Matches platform policy: paid fees are generally not returned; refund-request
 * statuses get the more specific refund-pipeline copy.
 */
export function clientAppointmentCancelledToastCopy(
	appointment: Pick<
		Appointment,
		| "title"
		| "appointmentPurpose"
		| "cancelledBy"
		| "declineReason"
		| "quoteTotalPhp"
		| "bookingPaymentMethod"
		| "releasedPaymentCredit"
		| "refundRequestStatus"
	>
): ClientCancelToastCopy {
	const title = appointment.title?.trim() || "Appointment"
	const isConsultation = (appointment.appointmentPurpose ?? "notarization") === "consultation"
	const serviceLabel = isConsultation ? "consultation" : "appointment"
	const reason = appointment.declineReason?.trim()
	const paid = appointmentLooksPaidForClient(appointment)

	if (appointment.refundRequestStatus === "pending_approval") {
		return {
			title: `${isConsultation ? "Consultation" : "Appointment"} cancelled`,
			description: reason
				? `${title} was cancelled (${reason}). Your refund request is waiting for admin approval — check Transactions for updates.`
				: `${title} was cancelled. Your refund request is waiting for admin approval — check Transactions for updates.`,
			actionLabel: "View Transactions",
		}
	}

	if (
		appointment.refundRequestStatus === "approved" ||
		appointment.refundRequestStatus === "processing"
	) {
		return {
			title: `${isConsultation ? "Consultation" : "Appointment"} cancelled`,
			description: `${title} was cancelled. Your refund is in progress with the payment provider — this can take a few business days.`,
			actionLabel: "View Transactions",
		}
	}

	if (appointment.refundRequestStatus === "completed") {
		return {
			title: `${isConsultation ? "Consultation" : "Appointment"} cancelled`,
			description: `${title} was cancelled. Your online payment has been refunded.`,
			actionLabel: "View Transactions",
		}
	}

	const who =
		appointment.cancelledBy === "enp"
			? "Your notary cancelled this"
			: appointment.cancelledBy === "client"
				? "This"
				: "This"

	if (paid) {
		return {
			title: `${isConsultation ? "Consultation" : "Appointment"} cancelled`,
			description: [
				`${who} ${serviceLabel}${reason ? ` (${reason})` : ""}.`,
				"The platform fee and EDST are non-refundable and are not returned to your original payment method. Any refund of the notarial act fee is between you and the ENP. The platform does not decide or issue that refund.",
				"Open Transactions for details, or contact support if you need help with this payment.",
			].join(" "),
			actionLabel: "View Transactions",
		}
	}

	return {
		title: `${isConsultation ? "Consultation" : "Appointment"} cancelled`,
		description: reason
			? `${who} ${serviceLabel}: ${title} (${reason}).`
			: `${who} ${serviceLabel}: ${title}.`,
		actionLabel: "View Transactions",
	}
}

export function clientRenSessionReadyToastCopy(
	appointment: Pick<Appointment, "title" | "appointmentPurpose" | "sessionMode">,
	kind: "join" | "signing"
): ClientSessionReadyToastCopy {
	const title = appointment.title?.trim() || "Session"
	const isConsultation = (appointment.appointmentPurpose ?? "notarization") === "consultation"
	if (kind === "signing") {
		return {
			title: "Document signing is ready",
			description: `${title} is ready for signing. Join the session to continue.`,
			actionLabel: "Proceed to Signing",
		}
	}
	return {
		title: isConsultation ? "Consultation session started" : "REN session started",
		description: `${title} is ready. Join now to enter the meeting.`,
		actionLabel: "Join Session",
	}
}

/** ENP cancel-dialog note when the booking was paid. */
export function enpCancelPaidBookingNotice(args: {
	amountPhp: number
	isConsultation: boolean
}): string {
	const amount = `₱${args.amountPhp.toLocaleString("en-PH")}`
	const service = args.isConsultation ? "consultation" : "appointment"
	return `This ${service} was paid (${amount}). The platform fee and EDST are non-refundable. Any refund of the notarial act fee is between the client and you. The platform does not decide or issue that refund. The client will be notified in-app, by email, and in QChat.`
}

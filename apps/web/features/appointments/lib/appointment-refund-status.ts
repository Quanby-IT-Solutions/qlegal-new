import type { Appointment } from "@repo/contracts"

export type AppointmentRefundRequestStatus = NonNullable<Appointment["refundRequestStatus"]>

export function isAppointmentRefundAwaitingAdmin(
	status: Appointment["refundRequestStatus"]
): boolean {
	return status === "pending_approval" || status === "processing" || status === "approved"
}

export function appointmentRefundStatusNotice(
	status: Appointment["refundRequestStatus"]
): { title: string; description: string } | null {
	switch (status) {
		case "pending_approval":
			return {
				title: "Refund pending admin review",
				description:
					"Your online payment refund was submitted and is waiting for admin approval. We will update this appointment when it is processed.",
			}
		case "approved":
		case "processing":
			return {
				title: "Refund in progress",
				description:
					"Admin approved your refund. The payment provider is processing it — this may take a little time.",
			}
		case "completed":
			return {
				title: "Refund completed",
				description: "Your online payment has been refunded for this cancelled appointment.",
			}
		case "failed":
			return {
				title: "Refund could not be completed",
				description:
					"We could not finish the refund automatically. Please contact support if you still need assistance.",
			}
		case "rejected":
			return {
				title: "Refund request declined",
				description:
					"Admin declined the refund request. If your appointment was restored, you can join when the notary starts the session.",
			}
		default:
			return null
	}
}

export function appointmentCancelledToastMessage(
	refundRequestStatus: Appointment["refundRequestStatus"]
): string {
	if (refundRequestStatus === "pending_approval") {
		return "Appointment cancelled. Your refund request is waiting for admin approval."
	}
	return "Appointment cancelled."
}

import { toast } from "sonner"

const announcedAppointmentIds = new Set<string>()

/** One toast per appointment until the client submits proof again. */
export function announceExternalPaymentRejected(
	appointmentId: string,
	reason: string | null | undefined
) {
	if (announcedAppointmentIds.has(appointmentId)) return
	announcedAppointmentIds.add(appointmentId)
	const detail = reason?.trim()
	toast.error(
		detail ? `The ENP rejected your payment: ${detail}` : "The ENP rejected your payment."
	)
}

export function forgetExternalPaymentRejection(appointmentId: string) {
	announcedAppointmentIds.delete(appointmentId)
}

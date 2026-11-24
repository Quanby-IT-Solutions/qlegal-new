"use client"

import { InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { Appointment } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"

export function AppointmentEnpCancelledPaymentNotice({
	appointment,
	viewer,
}: {
	appointment: Pick<
		Appointment,
		| "status"
		| "bookingPaymentMethod"
		| "refundRequestStatus"
		| "releasedPaymentCredit"
		| "declineReason"
		| "quoteTotalPhp"
	>
	viewer: "client" | "enp"
}) {
	if (appointment.status !== "cancelled") return null
	if (viewer === "client" && appointment.refundRequestStatus) return null

	if (viewer === "enp") {
		return (
			<Alert className="border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-950/30">
				<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} className="text-slate-600" />
				<AlertTitle className="text-slate-900 dark:text-slate-100">
					Appointment cancelled
				</AlertTitle>
				<AlertDescription className="text-left">
					<p className="text-muted-foreground text-xs leading-relaxed">
						This appointment was cancelled
						{appointment.declineReason ? (
							<>
								{" "}
								<span className="text-foreground/80">({appointment.declineReason})</span>
							</>
						) : null}
						. A secretary may arrange a replacement ENP. No client payment action is required from
						you.
					</p>
				</AlertDescription>
			</Alert>
		)
	}

	if (appointment.refundRequestStatus) return null

	const hadOnlinePayment =
		appointment.bookingPaymentMethod === "online" ||
		(appointment.releasedPaymentCredit !== undefined &&
			appointment.releasedPaymentCredit !== null) ||
		(typeof appointment.quoteTotalPhp === "number" && appointment.quoteTotalPhp > 0)

	if (!hadOnlinePayment) return null

	return (
		<Alert className="border-sky-200 bg-sky-50/80 dark:border-sky-900 dark:bg-sky-950/30">
			<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} className="text-sky-600" />
			<AlertTitle className="text-sky-900 dark:text-sky-100">Payment status</AlertTitle>
			<AlertDescription className="text-left">
				<p className="text-muted-foreground text-xs leading-relaxed">
					Your notary cancelled this appointment
					{appointment.declineReason ? (
						<>
							{" "}
							<span className="text-foreground/80">({appointment.declineReason})</span>
						</>
					) : null}
					. The platform fee and EDST are non-refundable and are not returned to your original
					payment method. Any refund of the notarial act fee is between you and the ENP. The
					platform does not decide or issue that refund. If you need help with this payment, contact
					support from Transactions or QChat.
				</p>
			</AlertDescription>
		</Alert>
	)
}

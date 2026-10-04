"use client"

import { CheckmarkCircle02Icon, InformationCircleIcon } from "@hugeicons/core-free-icons"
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

	const credit = appointment.releasedPaymentCredit
	const hadOnlinePayment =
		appointment.bookingPaymentMethod === "online" || (credit !== undefined && credit !== null)

	if (!hadOnlinePayment) return null

	const creditUsed = credit?.status === "applied"

	if (creditUsed) {
		const appliedTitle = credit.appliedToAppointmentTitle?.trim()

		return (
			<Alert className="border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/30">
				<HugeiconsIcon
					icon={CheckmarkCircle02Icon}
					strokeWidth={2}
					className="text-emerald-600 dark:text-emerald-400"
				/>
				<AlertTitle className="text-emerald-800 dark:text-emerald-200">Payment status</AlertTitle>
				<AlertDescription className="space-y-2 text-left">
					<p className="text-muted-foreground text-xs leading-relaxed">
						Your notary cancelled this appointment
						{appointment.declineReason ? (
							<>
								{" "}
								<span className="text-foreground/80">({appointment.declineReason})</span>
							</>
						) : null}
						. The payment credit from this cancellation was applied
						{appliedTitle ? (
							<>
								{" "}
								to <strong>{appliedTitle}</strong>
							</>
						) : (
							" to another booking"
						)}
						.
					</p>
				</AlertDescription>
			</Alert>
		)
	}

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
					. The payment credit from this cancellation is available in your wallet. It is applied
					automatically to your next notarization quote.
				</p>
			</AlertDescription>
		</Alert>
	)
}

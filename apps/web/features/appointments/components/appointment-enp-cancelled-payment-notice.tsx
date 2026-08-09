"use client"

import type { Route } from "next"
import Link from "next/link"
import { CheckmarkCircle02Icon, InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { Appointment } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export function AppointmentEnpCancelledPaymentNotice({
	appointment,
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
}) {
	if (appointment.status !== "cancelled") return null
	if (appointment.refundRequestStatus) return null

	const credit = appointment.releasedPaymentCredit
	const hadOnlinePayment =
		appointment.bookingPaymentMethod === "online" || (credit !== undefined && credit !== null)

	if (!hadOnlinePayment) return null

	const amountPhp =
		credit?.amountPhp ??
		(typeof appointment.quoteTotalPhp === "number" && appointment.quoteTotalPhp > 0
			? appointment.quoteTotalPhp
			: null)
	const creditUsed = credit?.status === "applied"

	if (creditUsed) {
		const appliedTitle = credit.appliedToAppointmentTitle?.trim() || "your next booking"

		return (
			<Alert className="border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/30">
				<HugeiconsIcon
					icon={CheckmarkCircle02Icon}
					strokeWidth={2}
					className="text-emerald-600 dark:text-emerald-400"
				/>
				<AlertTitle className="text-emerald-800 dark:text-emerald-200">
					{amountPhp !== null && amountPhp > 0 ? (
						<>
							<span className="text-lg font-bold tabular-nums">{formatPhp(amountPhp)}</span>
							<span className="mt-0.5 block text-sm font-medium">used on your next booking</span>
						</>
					) : (
						"Payment credit used on your next booking"
					)}
				</AlertTitle>
				<AlertDescription className="space-y-2 text-left">
					<p className="text-muted-foreground text-xs leading-relaxed">
						Your notary cancelled this appointment
						{appointment.declineReason ? (
							<>
								{" "}
								<span className="text-foreground/80">({appointment.declineReason})</span>
							</>
						) : null}
						.{" "}
						{amountPhp !== null && amountPhp > 0 ? (
							<>
								Your <strong>{formatPhp(amountPhp)}</strong> credit was applied to{" "}
								<strong>{appliedTitle}</strong> instead of a cash refund.
							</>
						) : (
							<>
								Your payment credit was applied to <strong>{appliedTitle}</strong> instead of a cash
								refund.
							</>
						)}
					</p>
				</AlertDescription>
			</Alert>
		)
	}

	return (
		<Alert className="border-sky-200 bg-sky-50/80 dark:border-sky-900 dark:bg-sky-950/30">
			<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} className="text-sky-600" />
			<AlertTitle className="text-sky-900 dark:text-sky-100">
				{amountPhp !== null && amountPhp > 0 ? (
					<>
						<span className="text-lg font-bold tabular-nums">{formatPhp(amountPhp)}</span>
						<span className="mt-0.5 block text-sm font-medium">
							saved for your next booking
						</span>
					</>
				) : (
					"Payment credit saved for your next booking"
				)}
			</AlertTitle>
			<AlertDescription className="space-y-3 text-left">
				<p className="text-muted-foreground text-xs leading-relaxed">
					Your notary cancelled this appointment
					{appointment.declineReason ? (
						<>
							{" "}
							<span className="text-foreground/80">({appointment.declineReason})</span>
						</>
					) : null}
					.{" "}
					{amountPhp !== null && amountPhp > 0 ? (
						<>
							This <strong>{formatPhp(amountPhp)}</strong> payment was{" "}
							<strong>not refunded as cash</strong>. It is saved as credit toward your next quote.
						</>
					) : (
						<>
							Your online payment was <strong>not refunded as cash</strong>. Credit was saved for
							your next quote.
						</>
					)}
				</p>

				<div className="space-y-1.5">
					<p className="text-foreground text-xs font-medium">How to use your credit</p>
					<ol className="text-muted-foreground list-decimal space-y-1 pl-4 text-xs leading-relaxed">
						<li>Book a notary or open a new quote under Notarize.</li>
						<li>When you pay the quote online, any saved credit is applied automatically.</li>
					</ol>
				</div>

				<div className="flex flex-wrap gap-2">
					<Link
						href={"/book-appointments" as Route}
						className={cn(buttonVariants({ size: "sm" }), "w-full sm:w-auto")}
					>
						Book appointment
					</Link>
				</div>
			</AlertDescription>
		</Alert>
	)
}

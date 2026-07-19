"use client"

import type { Route } from "next"
import Link from "next/link"
import { CheckmarkCircle02Icon, InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { Appointment } from "@repo/contracts"

import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"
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
		appointment.bookingPaymentMethod === "online" ||
		(credit !== undefined && credit !== null)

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
					{amountPhp !== null ? (
						<>
							<span className="text-lg font-bold tabular-nums">{formatPhp(amountPhp)}</span>
							<span className="mt-0.5 block text-sm font-medium">used on your next booking</span>
						</>
					) : (
						"Saved payment used on your next booking"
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
						{amountPhp !== null ? (
							<>
								Your <strong>{formatPhp(amountPhp)}</strong> payment was applied to{" "}
								<strong>{appliedTitle}</strong> instead of being refunded.
							</>
						) : (
							<>
								Your saved online payment was applied to <strong>{appliedTitle}</strong> instead of
								being refunded.
							</>
						)}
					</p>
					<PaymentSettlementHint
						variant="quote"
						settlementStatus={credit.settlementStatus}
						settlementDueAt={credit.settlementDueAt}
						settledAt={credit.settledAt}
						className="text-muted-foreground text-left text-xs leading-relaxed"
					/>
				</AlertDescription>
			</Alert>
		)
	}

	return (
		<Alert className="border-sky-200 bg-sky-50/80 dark:border-sky-900 dark:bg-sky-950/30">
			<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} className="text-sky-600" />
			<AlertTitle className="text-sky-900 dark:text-sky-100">
				{amountPhp !== null ? (
					<>
						<span className="text-lg font-bold tabular-nums">{formatPhp(amountPhp)}</span>
						<span className="mt-0.5 block text-sm font-medium">on hold for your next booking</span>
					</>
				) : (
					"Payment on hold for your next booking"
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
					{amountPhp !== null ? (
						<>
							This <strong>{formatPhp(amountPhp)}</strong> payment was <strong>not refunded</strong>
							. It stays on hold until you apply it to another quote.
						</>
					) : (
						<>
							Your online payment was <strong>not refunded</strong>. It stays on hold until you
							apply it to another quote.
						</>
					)}
				</p>

				{credit ? (
					<PaymentSettlementHint
						variant="reusable"
						settlementStatus={credit.settlementStatus}
						settlementDueAt={credit.settlementDueAt}
						settledAt={credit.settledAt}
						className="text-muted-foreground text-left text-xs leading-relaxed"
					/>
				) : (
					<p className="text-muted-foreground text-xs leading-relaxed">
						Funds stay on hold during the T+3 settlement period (about 3 business days) before they
						can settle to a notary. Until then, your saved balance can be applied to a new quote.
					</p>
				)}

				<div className="space-y-1.5">
					<p className="text-foreground text-xs font-medium">How to use your saved payment</p>
					<ol className="text-muted-foreground list-decimal space-y-1 pl-4 text-xs leading-relaxed">
						<li>Book a notary or open a new quote under Book Appointment.</li>
						<li>When you review the quote, open Pay session fees.</li>
						<li>
							If your saved balance covers the new quote total, tap{" "}
							<strong>Apply saved payment</strong> — no new checkout is needed.
						</li>
						<li>
							If the new quote costs more than your saved balance, you will need to pay the
							difference separately.
						</li>
					</ol>
				</div>

				<Link
					href={"/book-appointments" as Route}
					className={cn(buttonVariants({ size: "sm", variant: "outline" }), "w-full sm:w-auto")}
				>
					Book appointment
				</Link>
			</AlertDescription>
		</Alert>
	)
}

"use client"

import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { Appointment } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export function AppointmentAppliedSavedPaymentNotice({
	appointment,
}: {
	appointment: Pick<Appointment, "appliedSavedPaymentCredit">
}) {
	const credit = appointment.appliedSavedPaymentCredit
	if (!credit || credit.amountPhp <= 0) return null

	const sourceTitle = credit.releasedFromAppointmentTitle?.trim()

	return (
		<Alert className="border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/30">
			<HugeiconsIcon
				icon={CheckmarkCircle02Icon}
				strokeWidth={2}
				className="text-emerald-600 dark:text-emerald-400"
			/>
			<AlertTitle className="text-emerald-800 dark:text-emerald-200">
				<span className="text-lg font-bold tabular-nums">{formatPhp(credit.amountPhp)}</span>
				<span className="mt-0.5 block text-sm font-medium">saved payment applied</span>
			</AlertTitle>
			<AlertDescription className="space-y-2 text-left">
				<p className="text-muted-foreground text-xs leading-relaxed">
					This booking was paid using your saved balance from
					{sourceTitle ? (
						<>
							{" "}
							<strong>{sourceTitle}</strong>
						</>
					) : (
						" a cancelled appointment"
					)}
					. No new checkout was required.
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

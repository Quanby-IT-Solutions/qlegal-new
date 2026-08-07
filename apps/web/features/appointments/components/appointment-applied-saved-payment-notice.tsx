"use client"

import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { Appointment } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { formatTokensLabel, tokensCreditedFromPhp } from "@/features/tokens/lib/token-display"

export function AppointmentAppliedSavedPaymentNotice({
	appointment,
}: {
	appointment: Pick<Appointment, "appliedSavedPaymentCredit">
}) {
	const credit = appointment.appliedSavedPaymentCredit
	if (!credit || credit.amountPhp <= 0) return null

	const amountTokens = tokensCreditedFromPhp(credit.amountPhp)
	const sourceTitle = credit.releasedFromAppointmentTitle?.trim()

	return (
		<Alert className="border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/30">
			<HugeiconsIcon
				icon={CheckmarkCircle02Icon}
				strokeWidth={2}
				className="text-emerald-600 dark:text-emerald-400"
			/>
			<AlertTitle className="text-emerald-800 dark:text-emerald-200">
				<span className="text-lg font-bold tabular-nums">{formatTokensLabel(amountTokens)}</span>
				<span className="mt-0.5 block text-sm font-medium">token credit applied</span>
			</AlertTitle>
			<AlertDescription className="space-y-2 text-left">
				<p className="text-muted-foreground text-xs leading-relaxed">
					This booking was paid using tokens from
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
			</AlertDescription>
		</Alert>
	)
}

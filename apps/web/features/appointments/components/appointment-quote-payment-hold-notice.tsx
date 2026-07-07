"use client"

import { InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { BookingQuotePaymentStatus } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"
import { useBookingQuotePaymentStatusQuery } from "@/features/appointments/api/appointments.hooks"

import type { AppointmentStatus } from "../lib/labels"

export function AppointmentQuotePaymentHoldNotice({
	appointmentId,
	status,
}: {
	appointmentId: string
	status: AppointmentStatus
}) {
	const enabled = status === "confirmed"
	const paymentQ = useBookingQuotePaymentStatusQuery(appointmentId, { enabled })

	if (!enabled || paymentQ.isLoading || paymentQ.isError) return null

	const paymentStatus = paymentQ.data as BookingQuotePaymentStatus | undefined
	const settlementStatus = paymentStatus?.settlementStatus
	if (settlementStatus !== "pending") return null

	return (
		<Alert className="bg-muted/40">
			<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} />
			<AlertTitle>Payment on hold (T+3)</AlertTitle>
			<AlertDescription>
				<PaymentSettlementHint
					variant="quote"
					settlementStatus={settlementStatus}
					settlementDueAt={paymentStatus?.settlementDueAt}
					settledAt={paymentStatus?.settledAt}
					className="text-muted-foreground text-left text-xs leading-relaxed"
				/>
			</AlertDescription>
		</Alert>
	)
}

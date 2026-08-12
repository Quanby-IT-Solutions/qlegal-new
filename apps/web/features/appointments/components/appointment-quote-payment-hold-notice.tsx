"use client"

import { InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { BookingQuotePaymentStatus } from "@repo/contracts"

import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"
import { buttonVariants } from "@/core/components/ui/button"
import {
	Popover,
	PopoverContent,
	PopoverHeader,
	PopoverTitle,
	PopoverTrigger,
} from "@/core/components/ui/popover"
import { cn } from "@/core/lib/utils"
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
		<Popover>
			<PopoverTrigger
				render={
					<button
						type="button"
						aria-label="Payment confirmed details"
						className={cn(
							buttonVariants({ size: "icon-sm", variant: "outline" }),
							"text-muted-foreground"
						)}
					>
						<HugeiconsIcon
							icon={InformationCircleIcon}
							strokeWidth={2}
							className="size-4"
							aria-hidden
						/>
					</button>
				}
			/>
			<PopoverContent side="top" align="end" className="w-80">
				<PopoverHeader>
					<PopoverTitle>Payment confirmed</PopoverTitle>
					<div>
						<PaymentSettlementHint
							variant="quote"
							settlementStatus={settlementStatus}
							settlementDueAt={paymentStatus?.settlementDueAt}
							settledAt={paymentStatus?.settledAt}
							className="text-muted-foreground text-left text-xs leading-relaxed"
						/>
					</div>
				</PopoverHeader>
			</PopoverContent>
		</Popover>
	)
}

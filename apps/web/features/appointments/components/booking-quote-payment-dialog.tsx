"use client"

import * as React from "react"
import { toast } from "sonner"

import type { Appointment, BookingQuotePaymentStatus } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAcceptBookingQuoteMutation,
	useAppointmentQuery,
	useBookingQuotePaymentStatusQuery,
} from "@/features/appointments/api/appointments.hooks"

import { BookingQuotePaymentPanel } from "./booking-quote-payment-panel"

type PaymentMethodChoice = "online" | "cash"

interface BookingQuotePaymentDialogProps {
	appointment: Appointment
	open: boolean
	onOpenChange: (open: boolean) => void
	onConfirmed?: () => void
	/** When set (e.g. document review IEN), cash confirm uses this instead of appointment accept. */
	onAcceptCash?: () => void
}

export function BookingQuotePaymentDialog({
	appointment,
	open,
	onOpenChange,
	onConfirmed,
	onAcceptCash,
}: BookingQuotePaymentDialogProps) {
	const isInPerson = appointment.sessionMode === "in_person"
	const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethodChoice>("online")
	const paidHandledRef = React.useRef(false)

	const acceptQuote = useAcceptBookingQuoteMutation()
	const aptQ = useAppointmentQuery(open ? appointment.id : undefined)
	const showOnlineFlow = !isInPerson || paymentMethod === "online"
	const appointmentConfirmed =
		aptQ.data?.status === "confirmed" || appointment.status === "confirmed"
	const paymentStatusQ = useBookingQuotePaymentStatusQuery(appointment.id, {
		enabled: open && showOnlineFlow && !appointmentConfirmed,
	})
	const quotePaid =
		(paymentStatusQ.data as BookingQuotePaymentStatus | undefined)?.paid ?? appointmentConfirmed

	React.useEffect(() => {
		if (!open) {
			setPaymentMethod("online")
			paidHandledRef.current = false
		}
	}, [open])

	const handlePaid = React.useCallback(() => {
		if (paidHandledRef.current) return
		paidHandledRef.current = true
		toast.success("Payment received — on hold for T+3 settlement")
		onOpenChange(false)
		onConfirmed?.()
	}, [onConfirmed, onOpenChange])

	React.useEffect(() => {
		if (!open || !quotePaid || paidHandledRef.current) return
		handlePaid()
	}, [handlePaid, open, quotePaid])

	function handleAcceptCash() {
		if (onAcceptCash) {
			onAcceptCash()
			return
		}
		if (acceptQuote.isPending) return
		acceptQuote.mutate(
			{ id: appointment.id, paymentMethod: "cash" },
			{
				onSuccess: () => {
					toast.success("Quote accepted — pay your notary in person at the session")
					onOpenChange(false)
					onConfirmed?.()
				},
				onError: err => {
					toast.error(getOrpcMutationErrorMessage(err, "Could not accept quote"))
				},
			}
		)
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[min(90vh,44rem)] w-full max-w-[calc(100%-2rem)] overflow-x-hidden overflow-y-auto sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Pay session fees</DialogTitle>
					<DialogDescription>
						{isInPerson
							? "Choose how you will pay, then confirm your appointment."
							: "Pay online to confirm your appointment. Your notary can start once payment succeeds."}
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-4">
					{isInPerson ? (
						<div className="space-y-2">
							<Label className="text-xs">Payment method</Label>
							<RadioGroup
								value={paymentMethod}
								onValueChange={v => setPaymentMethod(v as PaymentMethodChoice)}
								className="grid gap-2"
							>
								<div className="flex items-center gap-2 rounded-lg border p-3">
									<RadioGroupItem value="online" id="quote-pay-online" />
									<Label htmlFor="quote-pay-online" className="cursor-pointer font-normal">
										Pay online (AltPayNet)
									</Label>
								</div>
								<div className="flex items-center gap-2 rounded-lg border p-3">
									<RadioGroupItem value="cash" id="quote-pay-cash" />
									<Label htmlFor="quote-pay-cash" className="cursor-pointer font-normal">
										Pay cash in person at the session
									</Label>
								</div>
							</RadioGroup>
						</div>
					) : null}

					{showOnlineFlow ? (
						<BookingQuotePaymentPanel
							appointmentId={appointment.id}
							enabled={open && showOnlineFlow}
							onPaid={handlePaid}
						/>
					) : (
						<div className="bg-muted/50 space-y-2 rounded-lg p-3 text-sm">
							<p className="text-muted-foreground text-xs">
								You will pay your notary in cash at the in-person session. No online payment is
								required now.
							</p>
							{typeof appointment.quoteTotalPhp === "number" && appointment.quoteTotalPhp > 0 ? (
								<p className="font-semibold">
									Notarial fees due at session: ₱{appointment.quoteTotalPhp.toLocaleString("en-PH")}
								</p>
							) : null}
						</div>
					)}
				</div>

				<DialogFooter className="gap-2 sm:justify-between">
					<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
						Back
					</Button>
					{isInPerson && paymentMethod === "cash" ? (
						<Button
							type="button"
							onClick={handleAcceptCash}
							disabled={!onAcceptCash && acceptQuote.isPending}
						>
							{!onAcceptCash && acceptQuote.isPending ? "Confirming…" : "Confirm (pay cash)"}
						</Button>
					) : showOnlineFlow && quotePaid ? (
						<Button
							type="button"
							onClick={() => {
								onOpenChange(false)
								onConfirmed?.()
							}}
						>
							Done
						</Button>
					) : showOnlineFlow ? (
						<p className="text-muted-foreground self-center text-xs">
							Complete checkout above to confirm
						</p>
					) : null}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

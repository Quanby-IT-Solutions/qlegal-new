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
import { useRefetchOnPaymentReturn } from "@/core/hooks/use-refetch-on-payment-return"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAcceptBookingQuoteMutation,
	useAppointmentQuery,
	useBookingQuotePaymentBrandsQuery,
	useBookingQuotePaymentStatusQuery,
	useCreateBookingQuotePaymentMutation,
} from "@/features/appointments/api/appointments.hooks"
import { useAutoTlpePaymentLink } from "@/core/hooks/use-auto-tlpe-payment-link"
import { MeetingFeeBreakdownView } from "@/features/appointments/components/meeting/meeting-fee-breakdown"
import {
	defaultPaymentBrandLabel,
	MeetingPaymentBrandPicker,
	MeetingPaymentLinkDisplay,
} from "@/features/appointments/components/meeting/meeting-payment-panel"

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
	const [selectedBrandLabel, setSelectedBrandLabel] = React.useState("")

	const acceptQuote = useAcceptBookingQuoteMutation()
	const aptQ = useAppointmentQuery(appointment.id)
	const createPayment = useCreateBookingQuotePaymentMutation(appointment.id)

	const showOnlineFlow = !isInPerson || paymentMethod === "online"
	const paymentStatusQ = useBookingQuotePaymentStatusQuery(appointment.id, {
		enabled: open && showOnlineFlow,
		paymentOptionCode: selectedBrandLabel || undefined,
	})
	const paymentStatus = paymentStatusQ.data as BookingQuotePaymentStatus | undefined
	const paid = paymentStatus?.paid ?? false
	const showTlpeBrands = showOnlineFlow && !paid
	const brandsQ = useBookingQuotePaymentBrandsQuery(appointment.id, {
		enabled: open && showTlpeBrands,
	})
	const brands = React.useMemo(() => brandsQ.data?.brands ?? [], [brandsQ.data?.brands])

	React.useEffect(() => {
		if (!open) {
			setPaymentMethod("online")
			setSelectedBrandLabel("")
		}
	}, [open])

	React.useEffect(() => {
		if (!brands.length) return
		setSelectedBrandLabel(prev => {
			if (prev && brands.some(b => b.label === prev)) return prev
			return defaultPaymentBrandLabel(brands)
		})
	}, [brands])

	useRefetchOnPaymentReturn(
		() => {
			void paymentStatusQ.refetch()
			void aptQ.refetch()
		},
		open && showOnlineFlow && !paid
	)

	React.useEffect(() => {
		if (!open || aptQ.data?.status !== "confirmed") return
		toast.success("Payment received — appointment confirmed")
		onOpenChange(false)
		onConfirmed?.()
	}, [aptQ.data?.status, onConfirmed, onOpenChange, open])

	const { paymentUrl, linkReady, preparing, checkoutError } = useAutoTlpePaymentLink({
		enabled: open && showOnlineFlow && !paid && showTlpeBrands,
		selectedBrandLabel,
		paymentStatus,
		createPayment,
	})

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
						<>
							{paymentStatusQ.isLoading ? (
								<p className="text-muted-foreground text-sm">Loading fee breakdown…</p>
							) : paymentStatus?.breakdown ? (
								<div className="space-y-2">
									<p className="text-muted-foreground text-xs font-medium">Fee breakdown</p>
									<MeetingFeeBreakdownView
										breakdown={paymentStatus.breakdown}
										className="w-full"
									/>
								</div>
							) : null}

							{paid ? (
								<p className="text-center text-sm font-medium text-emerald-600">
									Payment received — confirming your appointment…
								</p>
							) : (
								<div className="space-y-3">
									{showTlpeBrands ? (
										brandsQ.isLoading ? (
											<p className="text-muted-foreground text-xs">Loading payment options…</p>
										) : brandsQ.isError ? (
											<p className="text-destructive text-xs" role="alert">
												Could not load payment methods.
											</p>
										) : brands.length > 0 ? (
											<MeetingPaymentBrandPicker
												brands={brands}
												selectedLabel={selectedBrandLabel}
												onSelect={setSelectedBrandLabel}
												disabled={preparing}
												defaultOpen={!linkReady}
											/>
										) : null
									) : null}

									{preparing ? (
										<p className="text-muted-foreground text-center text-xs">
											Preparing checkout…
										</p>
									) : null}

									{checkoutError ? (
										<p className="text-destructive text-center text-xs" role="alert">
											{checkoutError}
										</p>
									) : null}

									{linkReady && paymentUrl ? (
										<MeetingPaymentLinkDisplay
											paymentUrl={paymentUrl}
											brandLabel={paymentStatus?.selectedPaymentBrand ?? selectedBrandLabel}
										/>
									) : null}
								</div>
							)}
						</>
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
					) : showOnlineFlow && paid ? null : showOnlineFlow ? (
						<p className="text-muted-foreground self-center text-xs">
							Complete checkout above to confirm
						</p>
					) : null}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

"use client"

import * as React from "react"
import { format, parseISO } from "date-fns"
import { toast } from "sonner"

import type { Appointment, AppointmentAttachment } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAcceptBookingQuoteMutation,
	useAppointmentQuery,
} from "@/features/appointments/api/appointments.hooks"
import { useAppointmentAttachmentsQuery } from "@/features/appointments/api/meeting.hooks"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { EdstQuoteAttach } from "@/features/edst/components/edst-quote-attach"
import { PAYMENTS_COMING_SOON_MESSAGE } from "@/features/tokens/lib/token-purchase-gate"

import { BookingQuotePaymentDialog } from "./booking-quote-payment-dialog"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

interface BookingQuoteReviewDialogProps {
	appointment: Appointment | null
	open: boolean
	onOpenChange: (open: boolean) => void
	onResponded?: () => void
	/** Open the payment step immediately (e.g. after TLPE redirect). */
	openPaymentInitially?: boolean
}

function formatProposedMeeting(scheduledAt: string): string {
	try {
		return format(parseISO(scheduledAt), "MMM d, yyyy, h:mm a")
	} catch {
		return scheduledAt
	}
}

function resolveQuoteTotalPhp(
	appointment: Appointment | null | undefined,
	quotedLines: { feePhp?: number | null }[]
): number {
	const fromAppointment = appointment?.quoteTotalPhp
	if (typeof fromAppointment === "number" && fromAppointment > 0) {
		return Math.floor(fromAppointment)
	}
	let fromLines = 0
	for (const line of quotedLines) {
		if (typeof line.feePhp === "number" && line.feePhp > 0) {
			fromLines += Math.floor(line.feePhp)
		}
	}
	return fromLines
}

export function BookingQuoteReviewDialog({
	appointment,
	open,
	onOpenChange,
	onResponded,
	openPaymentInitially = false,
}: BookingQuoteReviewDialogProps) {
	const profileQ = useAuthProfileMeQuery()
	const paymentsDisabled = profileQ.data?.paymentsModuleEnabled !== true
	const acceptQuote = useAcceptBookingQuoteMutation()
	const attachmentsQ = useAppointmentAttachmentsQuery(appointment?.id, { enabled: open })
	const aptQ = useAppointmentQuery(open ? appointment?.id : undefined)
	const liveAppointment = (aptQ.data as Appointment | undefined) ?? appointment
	const [paymentOpen, setPaymentOpen] = React.useState(false)

	const attachments = attachmentsQ.data as AppointmentAttachment[] | undefined
	const quotedLines =
		attachments?.filter(
			(att: AppointmentAttachment) => typeof att.feePhp === "number" && att.feePhp > 0
		) ?? []

	const quoteTotalPhp = resolveQuoteTotalPhp(liveAppointment, quotedLines)
	const feeRequired = quoteTotalPhp > 0
	const paymentAppointment =
		liveAppointment && appointment
			? {
					...liveAppointment,
					quoteTotalPhp: quoteTotalPhp > 0 ? quoteTotalPhp : liveAppointment.quoteTotalPhp,
				}
			: appointment

	React.useEffect(() => {
		if (!open) {
			setPaymentOpen(false)
			return
		}
		if (openPaymentInitially && feeRequired && !paymentsDisabled) {
			setPaymentOpen(true)
		}
	}, [open, openPaymentInitially, feeRequired, paymentsDisabled])

	function openPayment() {
		if (paymentsDisabled) {
			toast.message("Coming soon", { description: PAYMENTS_COMING_SOON_MESSAGE })
			return
		}
		setPaymentOpen(true)
	}

	function handleAcceptZeroFee() {
		if (!appointment || acceptQuote.isPending) return
		acceptQuote.mutate(
			{ id: appointment.id },
			{
				onSuccess: () => {
					toast.success("Quote accepted — appointment confirmed")
					onOpenChange(false)
					onResponded?.()
				},
				onError: err => {
					toast.error(getOrpcMutationErrorMessage(err, "Could not accept quote"))
				},
			}
		)
	}

	function handlePaymentConfirmed() {
		onOpenChange(false)
		onResponded?.()
	}

	return (
		<>
			<Dialog open={open} onOpenChange={onOpenChange}>
				<DialogContent className="flex max-h-[min(90vh,44rem)] w-full max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
					<div className="shrink-0 space-y-1.5 border-b px-4 pt-4 pr-12 pb-3">
						<DialogHeader className="gap-1.5">
							<DialogTitle>Review notary quote</DialogTitle>
							<DialogDescription>
								Your notary reviewed your document and proposed the following fees and meeting time.
								To cancel, contact your notary — only they can withdraw this booking.
							</DialogDescription>
						</DialogHeader>
					</div>

					<div className="min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto px-4 py-4">
						{appointment?.scheduledAt ? (
							<div className="space-y-1">
								<p className="text-muted-foreground text-xs font-medium">Proposed meeting</p>
								<p className="text-sm font-medium">
									{formatProposedMeeting(appointment.scheduledAt)}
								</p>
							</div>
						) : null}

						{attachmentsQ.isLoading ? (
							<p className="text-muted-foreground text-sm">Loading quote…</p>
						) : (
							<ul className="space-y-2">
								{quotedLines.map(line => (
									<li key={line.fileObjectId} className="space-y-3 rounded-lg border p-3 text-sm">
										<div className="flex items-start justify-between gap-3">
											<div className="min-w-0">
												<p className="truncate font-medium">{line.documentName ?? "Document"}</p>
												<p className="text-muted-foreground text-xs">
													{line.documentType
														? (NOTARIZATION_TYPE_LABELS[
																line.documentType as keyof typeof NOTARIZATION_TYPE_LABELS
															] ?? line.documentType)
														: "Notarial act"}
												</p>
											</div>
											<p className="shrink-0 font-medium">{formatPhp(line.feePhp ?? 0)}</p>
										</div>
										<EdstQuoteAttach
											count={line.edstCount ?? 0}
											documentType={line.documentName ?? line.documentType}
											feeWaived={(line.feePhp ?? 0) <= 0}
										/>
									</li>
								))}
							</ul>
						)}

						{appointment?.quoteNotes ? (
							<div className="bg-muted/50 rounded-lg p-3 text-sm">
								<p className="text-muted-foreground mb-1 text-xs font-medium">Notary notes</p>
								<p>{appointment.quoteNotes}</p>
							</div>
						) : null}

						{quoteTotalPhp > 0 ? (
							<p className="text-sm font-semibold">Total: {formatPhp(quoteTotalPhp)}</p>
						) : null}
					</div>

					<DialogFooter className="mx-0 mb-0 w-full shrink-0 flex-col-reverse gap-2 rounded-none sm:flex-row sm:justify-end">
						{feeRequired ? (
							paymentsDisabled ? (
								<Button
									type="button"
									variant="secondary"
									disabled
									className="opacity-60"
									onClick={openPayment}
								>
									Coming soon
								</Button>
							) : (
								<Button type="button" onClick={openPayment}>
									Pay now
								</Button>
							)
						) : (
							<Button type="button" onClick={handleAcceptZeroFee} disabled={acceptQuote.isPending}>
								{acceptQuote.isPending ? "Accepting…" : "Accept quote"}
							</Button>
						)}
					</DialogFooter>
				</DialogContent>
			</Dialog>

			{paymentAppointment && feeRequired ? (
				<BookingQuotePaymentDialog
					appointment={paymentAppointment}
					open={paymentOpen}
					onOpenChange={setPaymentOpen}
					onConfirmed={handlePaymentConfirmed}
				/>
			) : null}
		</>
	)
}

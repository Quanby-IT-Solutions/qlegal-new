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
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAcceptBookingQuoteMutation,
	useAppointmentQuery,
	useAppointmentStatusMutation,
	useDeclineBookingQuoteMutation,
} from "@/features/appointments/api/appointments.hooks"
import { useAppointmentAttachmentsQuery } from "@/features/appointments/api/meeting.hooks"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { appointmentCancelledToastMessage } from "@/features/appointments/lib/appointment-refund-status"

import { BookingQuotePaymentDialog } from "./booking-quote-payment-dialog"
import { CancelAppointmentDialog } from "./cancel-appointment-dialog"

interface BookingQuoteReviewDialogProps {
	appointment: Appointment | null
	open: boolean
	onOpenChange: (open: boolean) => void
	onResponded?: () => void
	/** Open the payment step immediately (e.g. after TLPE redirect). */
	openPaymentInitially?: boolean
}

function formatFeePhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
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
	const acceptQuote = useAcceptBookingQuoteMutation()
	const declineQuote = useDeclineBookingQuoteMutation()
	const cancelAppointment = useAppointmentStatusMutation()
	const attachmentsQ = useAppointmentAttachmentsQuery(appointment?.id, { enabled: open })
	const aptQ = useAppointmentQuery(open ? appointment?.id : undefined)
	const liveAppointment = (aptQ.data as Appointment | undefined) ?? appointment
	const [declineReason, setDeclineReason] = React.useState("")
	const [mode, setMode] = React.useState<"review" | "decline">("review")
	const [paymentOpen, setPaymentOpen] = React.useState(false)
	const [cancelOpen, setCancelOpen] = React.useState(false)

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
			setDeclineReason("")
			setMode("review")
			setPaymentOpen(false)
			setCancelOpen(false)
			return
		}
		if (openPaymentInitially && feeRequired) {
			setPaymentOpen(true)
		}
	}, [open, openPaymentInitially, feeRequired])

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

	function handleDecline(e: React.FormEvent) {
		e.preventDefault()
		if (!appointment || declineQuote.isPending) return
		const reason = declineReason.trim()
		if (!reason) {
			toast.error("Please provide a reason for declining")
			return
		}
		declineQuote.mutate(
			{ id: appointment.id, declineReason: reason },
			{
				onSuccess: () => {
					toast.success("Quote declined")
					onOpenChange(false)
					onResponded?.()
				},
				onError: err => {
					toast.error(getOrpcMutationErrorMessage(err, "Could not decline quote"))
				},
			}
		)
	}

	function handlePaymentConfirmed() {
		onOpenChange(false)
		onResponded?.()
	}

	function handleCancelConfirm() {
		if (!appointment || cancelAppointment.isPending) return
		cancelAppointment.mutate(
			{ id: appointment.id, status: "cancelled" },
			{
				onSuccess: appointment => {
					toast.success(appointmentCancelledToastMessage(appointment.refundRequestStatus))
					setCancelOpen(false)
					onOpenChange(false)
					onResponded?.()
				},
				onError: err => {
					toast.error(getOrpcMutationErrorMessage(err, "Could not cancel appointment"))
				},
			}
		)
	}

	return (
		<>
			<Dialog open={open} onOpenChange={onOpenChange}>
				<DialogContent className="max-h-[min(90vh,44rem)] w-full max-w-[calc(100%-2rem)] overflow-x-hidden overflow-y-auto sm:max-w-2xl">
					<DialogHeader>
						<DialogTitle>
							{mode === "decline" ? "Decline quote" : "Review notary quote"}
						</DialogTitle>
						<DialogDescription>
							{mode === "decline"
								? "Tell your notary why you are declining this quote."
								: "Your notary reviewed your document and proposed the following fees and meeting time."}
						</DialogDescription>
					</DialogHeader>

					{mode === "review" ? (
						<div className="space-y-4">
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
										<li
											key={line.fileObjectId}
											className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm"
										>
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
											<p className="shrink-0 font-medium">
												₱{(line.feePhp ?? 0).toLocaleString("en-PH")}
											</p>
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
								<p className="text-sm font-semibold">Total: {formatFeePhp(quoteTotalPhp)}</p>
							) : null}

							<DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
								<div className="flex flex-wrap gap-2">
									<Button type="button" variant="outline" onClick={() => setMode("decline")}>
										Decline
									</Button>
									<Button
										type="button"
										variant="ghost"
										className="text-destructive hover:text-destructive"
										onClick={() => setCancelOpen(true)}
									>
										Cancel appointment
									</Button>
								</div>
								{feeRequired ? (
									<Button type="button" onClick={() => setPaymentOpen(true)}>
										Pay now
									</Button>
								) : (
									<Button
										type="button"
										onClick={handleAcceptZeroFee}
										disabled={acceptQuote.isPending}
									>
										{acceptQuote.isPending ? "Accepting…" : "Accept quote"}
									</Button>
								)}
							</DialogFooter>
						</div>
					) : (
						<form onSubmit={handleDecline} className="space-y-4">
							<div className="space-y-1.5">
								<Label htmlFor="decline-quote-reason">Reason</Label>
								<Textarea
									id="decline-quote-reason"
									value={declineReason}
									onChange={e => setDeclineReason(e.target.value)}
									rows={3}
									placeholder="e.g. Fee too high, need a different act…"
								/>
							</div>
							<DialogFooter>
								<Button type="button" variant="outline" onClick={() => setMode("review")}>
									Back
								</Button>
								<Button type="submit" variant="destructive" disabled={declineQuote.isPending}>
									{declineQuote.isPending ? "Declining…" : "Decline quote"}
								</Button>
							</DialogFooter>
						</form>
					)}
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

			<CancelAppointmentDialog
				open={cancelOpen}
				onOpenChange={setCancelOpen}
				appointmentTitle={appointment?.title}
				onConfirm={handleCancelConfirm}
				isPending={cancelAppointment.isPending}
			/>
		</>
	)
}

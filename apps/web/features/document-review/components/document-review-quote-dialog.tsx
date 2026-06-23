"use client"

import * as React from "react"
import { toast } from "sonner"

import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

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
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { BookingQuotePaymentDialog } from "@/features/appointments/components/booking-quote-payment-dialog"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"

import {
	useAcceptDocumentReviewQuoteMutation,
	useDeclineDocumentReviewQuoteMutation,
	useEnsureDocumentReviewQuoteAppointmentMutation,
} from "../api/document-review.hooks"
import { formatSlotIso } from "../lib/constants"

interface DocumentReviewQuoteDialogProps {
	request: DocumentReviewRequest | null
	open: boolean
	onOpenChange: (open: boolean) => void
	onResponded?: () => void
	/** Open the payment step immediately (e.g. after TLPE redirect). */
	openPaymentInitially?: boolean
}

function resolveQuoteTotalPhp(
	request: DocumentReviewRequest | null,
	quotedLines: { feePhp?: number | null }[]
): number {
	if (typeof request?.quoteTotalPhp === "number" && request.quoteTotalPhp > 0) {
		return request.quoteTotalPhp
	}
	return quotedLines.reduce(
		(sum, line) => sum + (typeof line.feePhp === "number" && line.feePhp > 0 ? line.feePhp : 0),
		0
	)
}

export function DocumentReviewQuoteDialog({
	request,
	open,
	onOpenChange,
	onResponded,
	openPaymentInitially = false,
}: DocumentReviewQuoteDialogProps) {
	const acceptQuote = useAcceptDocumentReviewQuoteMutation()
	const declineQuote = useDeclineDocumentReviewQuoteMutation()
	const ensureQuoteAppointment = useEnsureDocumentReviewQuoteAppointmentMutation()
	const [declineReason, setDeclineReason] = React.useState("")
	const [mode, setMode] = React.useState<"review" | "decline">("review")
	const [paymentOpen, setPaymentOpen] = React.useState(false)
	const [quoteAppointmentId, setQuoteAppointmentId] = React.useState<string | null>(null)
	const [paymentAppointment, setPaymentAppointment] = React.useState<Appointment | null>(null)

	const aptQ = useAppointmentQuery(paymentOpen ? quoteAppointmentId ?? undefined : undefined)

	const quotedLines = request?.files.filter(f => typeof f.feePhp === "number" && f.feePhp > 0) ?? []
	const quoteTotalPhp = resolveQuoteTotalPhp(request, quotedLines)
	const feeRequired = quoteTotalPhp > 0
	const isRen = request?.sessionMode === "remote"
	const scheduleLabel = isRen ? "meeting" : "visit"

	React.useEffect(() => {
		if (!open) {
			setDeclineReason("")
			setMode("review")
			setPaymentOpen(false)
			setQuoteAppointmentId(null)
			setPaymentAppointment(null)
		}
	}, [open])

	React.useEffect(() => {
		if (!open || !openPaymentInitially || !request || !feeRequired) return
		let cancelled = false
		void (async () => {
			try {
				if (request.quoteAppointmentId) {
					if (!cancelled) {
						setQuoteAppointmentId(request.quoteAppointmentId)
						setPaymentOpen(true)
					}
					return
				}
				const result = await ensureQuoteAppointment.mutateAsync(request.id)
				if (!cancelled) {
					setQuoteAppointmentId(result.appointmentId)
					setPaymentOpen(true)
				}
			} catch {
				/* parent handles toast on explicit Pay now */
			}
		})()
		return () => {
			cancelled = true
		}
	}, [open, openPaymentInitially, request, feeRequired, ensureQuoteAppointment])

	React.useEffect(() => {
		if (request?.quoteAppointmentId) {
			setQuoteAppointmentId(request.quoteAppointmentId)
		}
	}, [request?.quoteAppointmentId])

	React.useEffect(() => {
		if (aptQ.data) {
			setPaymentAppointment(aptQ.data as Appointment)
		}
	}, [aptQ.data])

	async function handlePayNow() {
		if (!request) return
		try {
			const result = await ensureQuoteAppointment.mutateAsync(request.id)
			setQuoteAppointmentId(result.appointmentId)
			if (result.reviewRequest) {
				setPaymentAppointment(null)
			}
			setPaymentOpen(true)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not start payment."))
		}
	}

	function handleAcceptZeroFee() {
		if (!request || acceptQuote.isPending) return
		acceptQuote.mutate(
			{ id: request.id },
			{
				onSuccess: () => {
					toast.success(
						isRen
							? "Quote accepted — your REN meeting is scheduled"
							: "Quote accepted — visit your notary for in-person signing"
					)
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
		if (!request) return
		if (isRen) {
			toast.success("Quote accepted — your REN meeting is scheduled")
			onOpenChange(false)
			onResponded?.()
			return
		}
		acceptQuote.mutate(
			{ id: request.id },
			{
				onSuccess: () => {
					toast.success("Quote accepted — visit your notary for in-person signing")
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
		if (!request || declineQuote.isPending) return
		const reason = declineReason.trim()
		if (!reason) {
			toast.error("Please provide a reason for declining")
			return
		}
		declineQuote.mutate(
			{ id: request.id, declineReason: reason },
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

	const paymentApt =
		paymentAppointment ??
		(quoteAppointmentId && request
			? ({
					id: quoteAppointmentId,
					sessionMode: request.sessionMode,
					quoteTotalPhp,
				} as Appointment)
			: null)

	return (
		<>
			<Dialog open={open} onOpenChange={onOpenChange}>
				<DialogContent className="max-h-[min(90vh,44rem)] w-full max-w-[calc(100%-2rem)] overflow-x-hidden overflow-y-auto sm:max-w-2xl">
					<DialogHeader>
						<DialogTitle>{mode === "decline" ? "Decline quote" : "Review notary quote"}</DialogTitle>
						<DialogDescription>
							{mode === "decline"
								? "Tell your notary why you are declining this quote."
								: `Your notary reviewed your document and proposed the following fees and ${scheduleLabel} time.`}
						</DialogDescription>
					</DialogHeader>

					{mode === "review" ? (
						<div className="space-y-4">
							{request?.quoteScheduledAt ? (
								<div className="bg-muted/50 rounded-lg p-3 text-sm">
									<p className="text-muted-foreground mb-1 text-xs font-medium">
										Proposed {scheduleLabel}
									</p>
									<p>{formatSlotIso(request.quoteScheduledAt)}</p>
								</div>
							) : (
								<div className="bg-muted/50 rounded-lg p-3 text-sm">
									<p className="text-muted-foreground mb-1 text-xs font-medium capitalize">
										{scheduleLabel} time
									</p>
									<p>
										{isRen
											? "Your notary will coordinate the session after you pay and confirm."
											: "Your notary will coordinate the in-person visit after you pay and confirm."}
									</p>
								</div>
							)}

							<ul className="space-y-2">
								{quotedLines.map(line => (
									<li
										key={line.fileObjectId}
										className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm"
									>
										<div className="min-w-0">
											<p className="truncate font-medium">{line.displayName ?? "Document"}</p>
											<p className="text-muted-foreground text-xs">
												{line.notarizationType
													? (NOTARIZATION_TYPE_LABELS[line.notarizationType] ??
														line.notarizationType)
													: "Notarial act"}
											</p>
										</div>
										<p className="shrink-0 font-medium">
											₱{(line.feePhp ?? 0).toLocaleString("en-PH")}
										</p>
									</li>
								))}
							</ul>

							{request?.quoteNotes ? (
								<div className="bg-muted/50 rounded-lg p-3 text-sm">
									<p className="text-muted-foreground mb-1 text-xs font-medium">Notary notes</p>
									<p>{request.quoteNotes}</p>
								</div>
							) : null}

							{quoteTotalPhp > 0 ? (
								<p className="text-sm font-semibold">
									Total: ₱{quoteTotalPhp.toLocaleString("en-PH")}
								</p>
							) : null}

							<DialogFooter className="gap-2 sm:justify-between">
								<Button type="button" variant="outline" onClick={() => setMode("decline")}>
									Decline
								</Button>
								{feeRequired ? (
									<Button
										type="button"
										onClick={() => void handlePayNow()}
										disabled={ensureQuoteAppointment.isPending}
									>
										{ensureQuoteAppointment.isPending ? "Loading…" : "Pay now"}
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
								<Label htmlFor="decline-review-quote-reason">Reason</Label>
								<Textarea
									id="decline-review-quote-reason"
									value={declineReason}
									onChange={e => setDeclineReason(e.target.value)}
									rows={3}
									placeholder="e.g. Fee too high, need a different time…"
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

			{paymentApt && feeRequired ? (
				<BookingQuotePaymentDialog
					appointment={paymentApt}
					open={paymentOpen}
					onOpenChange={setPaymentOpen}
					onConfirmed={handlePaymentConfirmed}
					onAcceptCash={
						!isRen
							? () => {
									if (!request) return
									acceptQuote.mutate(
										{ id: request.id, paymentMethod: "cash" },
										{
											onSuccess: () => {
												toast.success(
													"Quote accepted — pay your notary in person at the session"
												)
												onOpenChange(false)
												onResponded?.()
											},
											onError: err => {
												toast.error(
													getOrpcMutationErrorMessage(err, "Could not accept quote")
												)
											},
										}
									)
								}
							: undefined
					}
				/>
			) : null}
		</>
	)
}

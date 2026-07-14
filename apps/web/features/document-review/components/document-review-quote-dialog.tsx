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
import { cn } from "@/core/lib/utils"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { BookingQuotePaymentDialog } from "@/features/appointments/components/booking-quote-payment-dialog"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"

import {
	useAcceptDocumentReviewQuoteMutation,
	useDeclineDocumentReviewQuoteMutation,
	useEnsureDocumentReviewQuoteAppointmentMutation,
} from "../api/document-review.hooks"
import { formatSlotIso } from "../lib/constants"

const QUOTE_SLOT_STORAGE_PREFIX = "qlegal:doc-review-quote-slot:"

function quoteSlotStorageKey(reviewId: string) {
	return `${QUOTE_SLOT_STORAGE_PREFIX}${reviewId}`
}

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
	const [selectedSlot, setSelectedSlot] = React.useState("")
	const openPaymentInitiallyHandledRef = React.useRef(false)

	const aptQ = useAppointmentQuery(paymentOpen ? (quoteAppointmentId ?? undefined) : undefined)

	const quotedLines = request?.files.filter(f => typeof f.feePhp === "number" && f.feePhp > 0) ?? []
	const quoteTotalPhp = resolveQuoteTotalPhp(request, quotedLines)
	const feeRequired = quoteTotalPhp > 0
	const isRen = request?.sessionMode === "remote"
	const scheduleLabel = isRen ? "meeting" : "visit"

	const offeredSlots = React.useMemo(() => {
		if (!request) return []
		if (request.quoteProposedSlots.length > 0) return request.quoteProposedSlots
		if (request.quoteScheduledAt) return [request.quoteScheduledAt]
		return []
	}, [request])

	React.useEffect(() => {
		if (!open) {
			setDeclineReason("")
			setMode("review")
			setPaymentOpen(false)
			setQuoteAppointmentId(null)
			setPaymentAppointment(null)
			setSelectedSlot("")
			openPaymentInitiallyHandledRef.current = false
			return
		}
		if (request?.id) {
			const stored = sessionStorage.getItem(quoteSlotStorageKey(request.id))
			if (stored) {
				setSelectedSlot(stored)
			}
		}
		if (offeredSlots.length === 1) {
			setSelectedSlot(prev => prev || offeredSlots[0] || "")
		}
	}, [open, offeredSlots, request?.id])

	React.useEffect(() => {
		if (!request?.id || !selectedSlot.trim()) return
		sessionStorage.setItem(quoteSlotStorageKey(request.id), selectedSlot)
	}, [request?.id, selectedSlot])

	React.useEffect(() => {
		if (!open || !openPaymentInitially || !request || !feeRequired) return
		if (openPaymentInitiallyHandledRef.current) return
		openPaymentInitiallyHandledRef.current = true
		let cancelled = false
		void (async () => {
			try {
				const stored =
					(request.id ? sessionStorage.getItem(quoteSlotStorageKey(request.id)) : null) ?? ""
				const slot =
					stored.trim() ||
					selectedSlot.trim() ||
					(offeredSlots.length === 1 ? (offeredSlots[0]?.trim() ?? "") : "")

				if (request.quoteAppointmentId && !slot) {
					if (!cancelled) {
						setQuoteAppointmentId(request.quoteAppointmentId)
						setPaymentOpen(true)
					}
					return
				}

				const result = await ensureQuoteAppointment.mutateAsync({
					id: request.id,
					...(slot ? { selectedSlot: slot } : {}),
				})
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
	}, [
		open,
		openPaymentInitially,
		request?.id,
		request?.quoteAppointmentId,
		feeRequired,
		ensureQuoteAppointment,
		offeredSlots,
		selectedSlot,
	])

	React.useEffect(() => {
		if (request?.quoteAppointmentId) {
			setQuoteAppointmentId(request.quoteAppointmentId)
		}
	}, [request?.quoteAppointmentId])

	React.useEffect(() => {
		if (!aptQ.data) return
		setPaymentAppointment(prev => {
			const next = aptQ.data as Appointment
			if (prev?.id === next.id && prev?.status === next.status) return prev
			return next
		})
	}, [aptQ.data])

	const buildAcceptInput = React.useCallback(() => {
		if (!request) return null
		const slot =
			selectedSlot.trim() || (offeredSlots.length === 1 ? (offeredSlots[0]?.trim() ?? "") : "")
		return {
			id: request.id,
			...(slot ? { selectedSlot: slot } : {}),
		}
	}, [request, selectedSlot, offeredSlots])

	const validateSlotBeforeAccept = React.useCallback((): boolean => {
		if (offeredSlots.length > 0 && !selectedSlot) {
			toast.error("Choose one of the proposed times before accepting")
			return false
		}
		return true
	}, [offeredSlots, selectedSlot])

	async function handlePayNow() {
		if (!request) return
		if (!validateSlotBeforeAccept()) return
		try {
			const slot =
				selectedSlot.trim() ||
				(offeredSlots.length === 1 ? (offeredSlots[0]?.trim() ?? "") : "")
			const result = await ensureQuoteAppointment.mutateAsync({
				id: request.id,
				...(slot ? { selectedSlot: slot } : {}),
			})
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
		if (!validateSlotBeforeAccept()) return
		const input = buildAcceptInput()
		if (!input) return
		acceptQuote.mutate(input, {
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
		})
	}

	const acceptInFlightRef = React.useRef(false)

	const handlePaymentConfirmed = React.useCallback(() => {
		if (!request || acceptInFlightRef.current) return
		if (request.status === "approved") {
			toast.success(
				isRen
					? "Quote accepted — your REN meeting is scheduled"
					: "Quote accepted — visit your notary for in-person signing"
			)
			onOpenChange(false)
			onResponded?.()
			return
		}
		if (!validateSlotBeforeAccept()) return
		const input = buildAcceptInput()
		if (!input) return
		const acceptPayload = { ...input, paymentMethod: "online" as const }
		acceptInFlightRef.current = true
		acceptQuote.mutate(acceptPayload, {
			onSuccess: () => {
				if (request.id) sessionStorage.removeItem(quoteSlotStorageKey(request.id))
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
			onSettled: () => {
				acceptInFlightRef.current = false
			},
		})
	}, [
		acceptQuote,
		buildAcceptInput,
		isRen,
		onOpenChange,
		onResponded,
		request,
		validateSlotBeforeAccept,
	])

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

	const paymentApt = React.useMemo(() => {
		if (paymentAppointment) return paymentAppointment
		if (!quoteAppointmentId || !request) return null
		return {
			id: quoteAppointmentId,
			sessionMode: request.sessionMode,
			quoteTotalPhp,
		} as Appointment
	}, [paymentAppointment, quoteAppointmentId, quoteTotalPhp, request?.sessionMode])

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
								: `Your notary reviewed your document and proposed fees plus ${offeredSlots.length || "optional"} ${scheduleLabel} time${offeredSlots.length === 1 ? "" : "s"}.`}
						</DialogDescription>
					</DialogHeader>

					{mode === "review" ? (
						<div className="space-y-4">
							{offeredSlots.length > 0 ? (
								<div className="space-y-2">
									<p className="text-muted-foreground text-xs font-medium">
										Choose your preferred {scheduleLabel} time
									</p>
									<div className="space-y-2">
										{offeredSlots.map((slot, index) => {
											const active = selectedSlot === slot
											return (
												<button
													key={slot}
													type="button"
													onClick={() => setSelectedSlot(slot)}
													className={cn(
														"hover:bg-muted/60 flex w-full items-center gap-3 rounded-lg border p-3 text-left text-sm transition-colors",
														active && "border-primary bg-primary/5 ring-primary/30 ring-1"
													)}
												>
													<span
														className={cn(
															"flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
															active
																? "border-primary bg-primary text-primary-foreground"
																: "bg-background text-muted-foreground"
														)}
													>
														{index + 1}
													</span>
													<span className="font-medium">{formatSlotIso(slot)}</span>
												</button>
											)
										})}
									</div>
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
									if (!request || !validateSlotBeforeAccept()) return
									const input = buildAcceptInput()
									if (!input) return
									acceptQuote.mutate(
										{ ...input, paymentMethod: "cash" },
										{
											onSuccess: () => {
												toast.success("Quote accepted — pay your notary in person at the session")
												onOpenChange(false)
												onResponded?.()
											},
											onError: err => {
												toast.error(getOrpcMutationErrorMessage(err, "Could not accept quote"))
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

"use client"

import { useRef, useState } from "react"

import {
	APPOINTMENT_CANCEL_REASON_OTHER,
	CLIENT_CANCELLATION_POLICY,
	confirmCancelReasonOptionsFor,
	ENP_FULL_CANCELLATION_POLICY,
	normalizeAppointmentCancelReasonCode,
	resolveConfirmedCancellationReason,
} from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"

import { REN_IN_SESSION_CANCEL_FEE_NOTICE } from "../lib/ren-in-session-cancel"

export type CancelReasonPayload = {
	reason: string
	reasonCode: string
}

interface CancelAppointmentDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	appointmentTitle?: string
	onConfirm: (payload: CancelReasonPayload) => void | Promise<void>
	isPending?: boolean
	/** Acting party — drives Conflict of Time / Schedule copy. */
	actor?: "client" | "enp"
	/**
	 * Live REN/hybrid cancel: state platform fees are non-refundable and that a new
	 * schedule/reschedule with the ENP remains available.
	 */
	inSessionRen?: boolean
	/** @deprecated Fees removed; kept for call-site compat. */
	isFirstFreeCancellation?: boolean
	/** @deprecated Fees removed; kept for call-site compat. */
	cancellationFeePhp?: number
	/** Succeeded online payment amount that will not be returned. */
	creditToTokenPhp?: number
	creditToTokenTokens?: number
	/**
	 * ENP cancel of a paid booking: remind the notary that payment is not refunded
	 * and that the client will be notified.
	 */
	enpPaidBookingNotice?: string | null
	/** @deprecated Fee is never charged. */
	requiresCancellationFeePayment?: boolean
	/** @deprecated Fee is never charged. */
	deferFeeToNextQuotePhp?: number
	/** ENP alternative to the 1 Qredit full-cancellation debit. */
	onReschedule?: () => void
}

export function CancelAppointmentDialog({
	open,
	onOpenChange,
	appointmentTitle,
	onConfirm,
	isPending = false,
	actor = "client",
	inSessionRen = false,
	creditToTokenPhp = 0,
	enpPaidBookingNotice = null,
	onReschedule,
}: CancelAppointmentDialogProps) {
	const [selectedReason, setSelectedReason] = useState("")
	const [otherReason, setOtherReason] = useState("")
	const submittingRef = useRef(false)

	const reasonOptions = confirmCancelReasonOptionsFor(actor)
	const resolvedReason = resolveConfirmedCancellationReason(selectedReason, otherReason, actor)
	const showOtherField = selectedReason === APPOINTMENT_CANCEL_REASON_OTHER
	const selectedLabel = reasonOptions.find(opt => opt.value === selectedReason)?.label ?? null

	function reset() {
		setSelectedReason("")
		setOtherReason("")
		submittingRef.current = false
	}

	async function handleConfirm() {
		if (!resolvedReason || isPending || submittingRef.current) return
		submittingRef.current = true
		try {
			await onConfirm({
				reason: resolvedReason,
				reasonCode: normalizeAppointmentCancelReasonCode(selectedReason, reasonOptions),
			})
		} finally {
			submittingRef.current = false
		}
	}

	return (
		<AlertDialog
			open={open}
			onOpenChange={next => {
				if (!next) {
					if (isPending) return
					reset()
				}
				onOpenChange(next)
			}}
		>
			<AlertDialogContent className="flex max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] min-w-0 flex-col overflow-hidden sm:max-w-md">
				<div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto">
					<AlertDialogHeader className="min-w-0">
						<AlertDialogTitle>
							{inSessionRen ? "Cancel ongoing session" : "Confirm cancellation"}
						</AlertDialogTitle>
						<AlertDialogDescription className="min-w-0">
							{appointmentTitle ? (
								<>
									You are about to cancel{" "}
									<strong className="min-w-0 [overflow-wrap:anywhere] break-all">
										{appointmentTitle}
									</strong>
									. Choose a reason to continue.
								</>
							) : inSessionRen ? (
								"You are about to cancel this live session. Choose a reason to continue."
							) : (
								"You are about to cancel this appointment. Choose a reason to continue."
							)}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<div className="text-muted-foreground min-w-0 space-y-2 text-sm">
						{actor === "client" ? (
							<div>
								{inSessionRen ? REN_IN_SESSION_CANCEL_FEE_NOTICE : CLIENT_CANCELLATION_POLICY}
							</div>
						) : null}
						{actor === "enp" ? <div>{ENP_FULL_CANCELLATION_POLICY}</div> : null}
						{actor === "enp" && enpPaidBookingNotice?.trim() ? (
							<div
								className="max-w-full min-w-0 rounded-md border border-amber-200/80 bg-amber-50/90 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-50"
								role="note"
							>
								{enpPaidBookingNotice.trim()}
							</div>
						) : null}
						{actor === "client" && creditToTokenPhp > 0 ? (
							<div>
								Your online payment of <strong>₱{creditToTokenPhp.toLocaleString("en-PH")}</strong>{" "}
								includes a platform fee and EDST that are non-refundable.
							</div>
						) : null}
						<div>This cannot be undone.</div>
					</div>
					<div className="min-w-0 space-y-3">
						<div className="space-y-2">
							<Label htmlFor="confirm-cancel-reason">Reason</Label>
							<Select
								value={selectedReason}
								onValueChange={value => setSelectedReason(String(value ?? ""))}
								disabled={isPending}
							>
								<SelectTrigger id="confirm-cancel-reason" className="w-full min-w-0">
									{selectedLabel ? (
										<span className="truncate text-left">{selectedLabel}</span>
									) : (
										<SelectValue>Select a reason</SelectValue>
									)}
								</SelectTrigger>
								<SelectContent>
									{reasonOptions.map(option => (
										<SelectItem key={option.value} value={option.value}>
											{option.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							{actor === "client" && selectedReason === "expensive" ? (
								<p className="text-muted-foreground text-xs">
									The quotation or service fee is too high.
								</p>
							) : null}
							{selectedReason === "schedule_conflict" ? (
								<p className="text-muted-foreground text-xs">
									You are unavailable at the scheduled time.
								</p>
							) : null}
						</div>
						{showOtherField ? (
							<div className="space-y-2">
								<Label htmlFor="confirm-cancel-reason-other">Explain the reason</Label>
								<Textarea
									id="confirm-cancel-reason-other"
									value={otherReason}
									onChange={e => setOtherReason(e.target.value)}
									placeholder="Why are you cancelling?"
									rows={3}
									disabled={isPending}
									required
								/>
							</div>
						) : null}
					</div>
				</div>
				<AlertDialogFooter className="w-[calc(100%+2rem)] max-w-none shrink-0 flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
					<AlertDialogCancel className="w-full sm:w-auto" disabled={isPending}>
						Go Back
					</AlertDialogCancel>
					{actor === "enp" && onReschedule ? (
						<AlertDialogCancel
							className="w-full sm:w-auto"
							disabled={isPending}
							onClick={event => {
								event.preventDefault()
								onReschedule()
							}}
						>
							Reschedule
						</AlertDialogCancel>
					) : null}
					<AlertDialogAction
						className="w-full sm:w-auto"
						disabled={isPending || !resolvedReason}
						onClick={e => {
							e.preventDefault()
							void handleConfirm()
						}}
					>
						{isPending ? "Cancelling…" : "Confirm Cancellation"}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}

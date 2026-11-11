"use client"

import { useRef, useState } from "react"

import {
	APPOINTMENT_CANCEL_REASON_OTHER,
	CLIENT_CANCEL_BEFORE_PAYMENT,
	CLIENT_CANCELLATION_POLICY,
	CONFIRM_CANCEL_REASON_OPTIONS,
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
	/** Pending or quote sent: the client has not paid yet. */
	beforePayment?: boolean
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
	beforePayment = false,
}: CancelAppointmentDialogProps) {
	const [selectedReason, setSelectedReason] = useState("")
	const [otherReason, setOtherReason] = useState("")
	const submittingRef = useRef(false)

	const resolvedReason = resolveConfirmedCancellationReason(selectedReason, otherReason, actor)
	const showOtherField = selectedReason === APPOINTMENT_CANCEL_REASON_OTHER
	const selectedLabel =
		CONFIRM_CANCEL_REASON_OPTIONS.find(opt => opt.value === selectedReason)?.label ?? null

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
				reasonCode: normalizeAppointmentCancelReasonCode(
					selectedReason,
					CONFIRM_CANCEL_REASON_OPTIONS
				),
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
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>
						{inSessionRen ? "Cancel ongoing session" : "Confirm cancellation"}
					</AlertDialogTitle>
					<AlertDialogDescription>
						{appointmentTitle ? (
							<>
								You are about to cancel <strong>{appointmentTitle}</strong>. Choose a reason to
								continue.
							</>
						) : inSessionRen ? (
							"You are about to cancel this live session. Choose a reason to continue."
						) : (
							"You are about to cancel this appointment. Choose a reason to continue."
						)}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<div className="text-muted-foreground space-y-2 text-sm">
					{actor === "client" ? (
						<div>
							{beforePayment
								? CLIENT_CANCEL_BEFORE_PAYMENT
								: inSessionRen
									? REN_IN_SESSION_CANCEL_FEE_NOTICE
									: CLIENT_CANCELLATION_POLICY}
						</div>
					) : null}
					{actor === "enp" ? <div>{ENP_FULL_CANCELLATION_POLICY}</div> : null}
					{actor === "enp" && enpPaidBookingNotice?.trim() ? (
						<div
							className="border-amber-200/80 bg-amber-50/90 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-50 rounded-md border px-3 py-2 text-xs leading-relaxed"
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
				<div className="space-y-3">
					<div className="space-y-2">
						<Label htmlFor="confirm-cancel-reason">Reason</Label>
						<Select
							value={selectedReason}
							onValueChange={value => setSelectedReason(String(value ?? ""))}
							disabled={isPending}
						>
							<SelectTrigger id="confirm-cancel-reason" className="w-full">
								{selectedLabel ? (
									<span className="truncate text-left">{selectedLabel}</span>
								) : (
									<SelectValue>Select a reason</SelectValue>
								)}
							</SelectTrigger>
							<SelectContent>
								{CONFIRM_CANCEL_REASON_OPTIONS.map(option => (
									<SelectItem key={option.value} value={option.value}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						{selectedReason === "expensive" ? (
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
				<AlertDialogFooter>
					<AlertDialogCancel disabled={isPending}>Go Back</AlertDialogCancel>
					{actor === "enp" && onReschedule ? (
						<AlertDialogCancel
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

"use client"

import { useState } from "react"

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

import {
	CLIENT_CANCEL_REASON_OPTIONS,
	CLIENT_CANCEL_REASON_OTHER,
	normalizeAppointmentCancelReasonCode,
	resolveAppointmentCancelReason,
} from "../lib/appointment-cancel-reasons"

export type CancelReasonPayload = {
	reason: string
	reasonCode: string
}

interface CancelAppointmentDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	appointmentTitle?: string
	onConfirm: (payload: CancelReasonPayload) => void
	isPending?: boolean
	/** @deprecated Fees removed; kept for call-site compat. */
	isFirstFreeCancellation?: boolean
	/** @deprecated Fees removed; kept for call-site compat. */
	cancellationFeePhp?: number
	/** Succeeded online payment amount that will not be returned. */
	creditToTokenPhp?: number
	creditToTokenTokens?: number
	/** @deprecated Fee is never charged. */
	requiresCancellationFeePayment?: boolean
	/** @deprecated Fee is never charged. */
	deferFeeToNextQuotePhp?: number
}

export function CancelAppointmentDialog({
	open,
	onOpenChange,
	appointmentTitle,
	onConfirm,
	isPending = false,
	creditToTokenPhp = 0,
}: CancelAppointmentDialogProps) {
	const [selectedReason, setSelectedReason] = useState("")
	const [otherReason, setOtherReason] = useState("")

	const resolvedReason = resolveAppointmentCancelReason(
		selectedReason,
		otherReason,
		CLIENT_CANCEL_REASON_OPTIONS
	)
	const showOtherField = selectedReason === CLIENT_CANCEL_REASON_OTHER
	const selectedLabel =
		CLIENT_CANCEL_REASON_OPTIONS.find(opt => opt.value === selectedReason)?.label ?? null

	function reset() {
		setSelectedReason("")
		setOtherReason("")
	}

	return (
		<AlertDialog
			open={open}
			onOpenChange={next => {
				if (!next) reset()
				onOpenChange(next)
			}}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Cancel appointment?</AlertDialogTitle>
					<AlertDialogDescription>
						{appointmentTitle ? (
							<>
								You are about to cancel <strong>{appointmentTitle}</strong>.
							</>
						) : (
							"You are about to cancel this appointment."
						)}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<div className="text-muted-foreground space-y-2 text-sm">
					{creditToTokenPhp > 0 ? (
						<div>
							Your online payment of <strong>₱{creditToTokenPhp.toLocaleString("en-PH")}</strong>{" "}
							will not be returned.
						</div>
					) : null}
					<div>This cannot be undone.</div>
				</div>
				<div className="space-y-3">
					<div className="space-y-2">
						<Label htmlFor="client-cancel-reason">Reason</Label>
						<Select
							value={selectedReason}
							onValueChange={value => setSelectedReason(String(value ?? ""))}
							disabled={isPending}
						>
							<SelectTrigger id="client-cancel-reason" className="w-full">
								{selectedLabel ? (
									<span className="truncate text-left">{selectedLabel}</span>
								) : (
									<SelectValue>Select a reason</SelectValue>
								)}
							</SelectTrigger>
							<SelectContent>
								{CLIENT_CANCEL_REASON_OPTIONS.map(option => (
									<SelectItem key={option.value} value={option.value}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					{showOtherField ? (
						<div className="space-y-2">
							<Label htmlFor="client-cancel-reason-other">Tell us more</Label>
							<Textarea
								id="client-cancel-reason-other"
								value={otherReason}
								onChange={e => setOtherReason(e.target.value)}
								placeholder="Why are you cancelling?"
								rows={3}
								disabled={isPending}
							/>
						</div>
					) : null}
				</div>
				<AlertDialogFooter>
					<AlertDialogCancel disabled={isPending}>Keep appointment</AlertDialogCancel>
					<AlertDialogAction
						disabled={isPending || !resolvedReason}
						onClick={e => {
							e.preventDefault()
							if (!resolvedReason) return
							onConfirm({
								reason: resolvedReason,
								reasonCode: normalizeAppointmentCancelReasonCode(
									selectedReason,
									CLIENT_CANCEL_REASON_OPTIONS
								),
							})
						}}
					>
						{isPending ? "Cancelling…" : "Cancel appointment"}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}

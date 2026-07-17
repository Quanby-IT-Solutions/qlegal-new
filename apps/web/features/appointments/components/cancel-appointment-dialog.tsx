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
	isFirstFreeCancellation?: boolean
	cancellationFeePhp?: number
	creditToWalletPhp?: number
	requiresCancellationFeePayment?: boolean
}

export function CancelAppointmentDialog({
	open,
	onOpenChange,
	appointmentTitle,
	onConfirm,
	isPending = false,
	isFirstFreeCancellation = true,
	cancellationFeePhp = 0,
	creditToWalletPhp = 0,
	requiresCancellationFeePayment = false,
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
						<div className="text-muted-foreground space-y-2 text-sm">
							<p>
								{appointmentTitle ? (
									<>
										You are about to cancel <strong>{appointmentTitle}</strong>.
									</>
								) : (
									"You are about to cancel this appointment."
								)}
							</p>
							{creditToWalletPhp > 0 ? (
								<p>
									Your online payment of ₱{creditToWalletPhp.toLocaleString("en-PH")} will be
									credited to your <strong>QLegal Wallet</strong>. You can use it on your next quote
									or request a refund.
								</p>
							) : null}
							{isFirstFreeCancellation ? (
								<p>This is your first cancellation — no fee applies.</p>
							) : (
								<p>
									A cancellation fee of ₱{cancellationFeePhp.toLocaleString("en-PH")} will be
									deducted from your QLegal Wallet
									{requiresCancellationFeePayment
										? " after any credits from this booking are restored. You need enough wallet balance to cover the fee before cancelling."
										: ""}
									.
								</p>
							)}
							<p>This cannot be undone.</p>
						</div>
					</AlertDialogDescription>
				</AlertDialogHeader>
				<div className="space-y-3">
					<div className="space-y-2">
						<Label htmlFor="client-cancel-reason">Reason</Label>
						<Select
							value={selectedReason || undefined}
							onValueChange={value => setSelectedReason(String(value ?? ""))}
							disabled={isPending}
						>
							<SelectTrigger id="client-cancel-reason" className="w-full">
								{selectedLabel ? (
									<span className="truncate text-left">{selectedLabel}</span>
								) : (
									<SelectValue placeholder="Select a reason" />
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

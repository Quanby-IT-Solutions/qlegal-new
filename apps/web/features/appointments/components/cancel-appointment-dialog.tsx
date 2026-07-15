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
import { Textarea } from "@/core/components/ui/textarea"

interface CancelAppointmentDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	appointmentTitle?: string
	onConfirm: (reason: string) => void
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
	const [reason, setReason] = useState("")

	return (
		<AlertDialog
			open={open}
			onOpenChange={next => {
				if (!next) setReason("")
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
										? " (or collected now if your balance is insufficient)"
										: ""}
									.
								</p>
							)}
							<p>This cannot be undone.</p>
						</div>
					</AlertDialogDescription>
				</AlertDialogHeader>
				<div className="space-y-2">
					<Label htmlFor="client-cancel-reason">Reason</Label>
					<Textarea
						id="client-cancel-reason"
						value={reason}
						onChange={e => setReason(e.target.value)}
						placeholder="Why are you cancelling?"
						rows={3}
						disabled={isPending}
					/>
				</div>
				<AlertDialogFooter>
					<AlertDialogCancel disabled={isPending}>Keep appointment</AlertDialogCancel>
					<AlertDialogAction
						disabled={isPending || reason.trim().length < 1}
						onClick={e => {
							e.preventDefault()
							onConfirm(reason.trim())
						}}
					>
						{isPending ? "Cancelling…" : "Cancel appointment"}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}

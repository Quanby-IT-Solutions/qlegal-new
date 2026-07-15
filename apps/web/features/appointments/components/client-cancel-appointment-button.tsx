"use client"

import { useState } from "react"
import { toast } from "sonner"

import type { Appointment } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import {
	useCancelAppointmentMutation,
	useClientCancelPreviewQuery,
} from "../api/appointments.hooks"
import { useCreateCancellationFeePaymentMutation } from "../api/wallet.hooks"
import { canClientCancelAppointment } from "../lib/can-client-cancel-appointment"
import { CancelAppointmentDialog } from "./cancel-appointment-dialog"

export function ClientCancelAppointmentButton({ appointment }: { appointment: Appointment }) {
	const [open, setOpen] = useState(false)
	const cancel = useCancelAppointmentMutation()
	const feePayment = useCreateCancellationFeePaymentMutation()
	const previewQuery = useClientCancelPreviewQuery(appointment.id, open)

	if (!canClientCancelAppointment(appointment.status)) return null

	const preview = previewQuery.data

	async function handleConfirm(reason: string) {
		try {
			if (preview?.requiresCancellationFeePayment) {
				await feePayment.mutateAsync({ appointmentId: appointment.id })
				toast.success("Cancellation fee paid")
			}
			await cancel.mutateAsync({ id: appointment.id, reason })
			toast.success("Appointment cancelled")
			setOpen(false)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not cancel appointment"))
		}
	}

	return (
		<>
			<Button
				type="button"
				size="sm"
				variant="outline"
				onClick={() => setOpen(true)}
				disabled={cancel.isPending || feePayment.isPending}
			>
				Cancel
			</Button>
			<CancelAppointmentDialog
				open={open}
				onOpenChange={setOpen}
				appointmentTitle={appointment.title}
				isPending={cancel.isPending || feePayment.isPending || previewQuery.isLoading}
				isFirstFreeCancellation={preview?.isFirstFreeCancellation ?? true}
				cancellationFeePhp={preview?.cancellationFeePhp ?? 0}
				creditToWalletPhp={preview?.creditToWalletPhp ?? 0}
				requiresCancellationFeePayment={preview?.requiresCancellationFeePayment ?? false}
				onConfirm={handleConfirm}
			/>
		</>
	)
}

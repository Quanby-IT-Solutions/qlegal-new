"use client"

import { useState } from "react"
import { toast } from "sonner"

import type { Appointment } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import { useCancelAppointmentMutation } from "../api/appointments.hooks"
import { CancelAppointmentDialog } from "./cancel-appointment-dialog"

const ENP_CANCELLABLE_STATUSES: Appointment["status"][] = [
	"pending",
	"quote_sent",
	"confirmed",
	"in_session",
]

export function EnpCancelAppointmentButton({
	appointment,
	onCancelled,
}: {
	appointment: Appointment
	onCancelled?: () => void
}) {
	const [open, setOpen] = useState(false)
	const cancel = useCancelAppointmentMutation()

	if (!ENP_CANCELLABLE_STATUSES.includes(appointment.status)) return null

	async function handleConfirm(payload: { reason: string; reasonCode: string }) {
		try {
			await cancel.mutateAsync({
				id: appointment.id,
				reason: payload.reason,
				reasonCode: payload.reasonCode,
			})
			toast.success("Appointment cancelled")
			setOpen(false)
			onCancelled?.()
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not cancel appointment"))
		}
	}

	return (
		<>
			<Button
				type="button"
				size="sm"
				variant="destructive"
				onClick={() => setOpen(true)}
				disabled={cancel.isPending}
			>
				Cancel
			</Button>
			<CancelAppointmentDialog
				open={open}
				onOpenChange={setOpen}
				appointmentTitle={`${appointment.clientName} · ${appointment.title}`}
				actor="enp"
				isPending={cancel.isPending}
				onConfirm={handleConfirm}
			/>
		</>
	)
}

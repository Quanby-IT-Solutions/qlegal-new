"use client"

import { useState } from "react"
import { toast } from "sonner"

import type { Appointment } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import { useCancelAppointmentMutation } from "../api/appointments.hooks"
import { canCancelRenInSessionAppointment } from "../lib/ren-in-session-cancel"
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

	const inSessionRen = canCancelRenInSessionAppointment(appointment)

	async function handleConfirm(payload: { reason: string; reasonCode: string }) {
		try {
			await cancel.mutateAsync({
				id: appointment.id,
				reason: payload.reason,
				reasonCode: payload.reasonCode,
			})
			toast.success(inSessionRen ? "Session cancelled" : "Appointment cancelled")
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
				{inSessionRen ? "Cancel session" : "Cancel"}
			</Button>
			<CancelAppointmentDialog
				open={open}
				onOpenChange={setOpen}
				appointmentTitle={`${appointment.clientName} · ${appointment.title}`}
				actor="enp"
				inSessionRen={inSessionRen}
				isPending={cancel.isPending}
				onConfirm={handleConfirm}
			/>
		</>
	)
}

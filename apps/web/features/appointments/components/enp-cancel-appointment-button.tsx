"use client"

import { useState } from "react"
import { toast } from "sonner"

import type { Appointment } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import { useCancelAppointmentMutation } from "../api/appointments.hooks"
import { enpCancelPaidBookingNotice } from "../lib/client-appointment-lifecycle-toast"
import { notarizationCompleteBlocksCancel } from "../lib/meeting-client-no-show"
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
	// Sealed IEN / finished ENB must not stay cancellable — End/Done is the close path.
	if (
		notarizationCompleteBlocksCancel({
			appointmentPurpose: appointment.appointmentPurpose,
			enbSigningStatus: appointment.enbSigningStatus,
		})
	) {
		return null
	}

	const inSessionRen = canCancelRenInSessionAppointment(appointment)
	const paidPhp =
		typeof appointment.quoteTotalPhp === "number" && appointment.quoteTotalPhp > 0
			? appointment.quoteTotalPhp
			: 0
	const isConsultation = (appointment.appointmentPurpose ?? "notarization") === "consultation"
	const paidBookingNotice =
		paidPhp > 0
			? enpCancelPaidBookingNotice({ amountPhp: paidPhp, isConsultation })
			: null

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
				enpPaidBookingNotice={paidBookingNotice}
				isPending={cancel.isPending}
				onConfirm={handleConfirm}
			/>
		</>
	)
}

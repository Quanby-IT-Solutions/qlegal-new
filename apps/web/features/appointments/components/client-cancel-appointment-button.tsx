"use client"

import { useState } from "react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { Appointment } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"

import {
	useCancelAppointmentMutation,
	useClientCancelPreviewQuery,
} from "../api/appointments.hooks"
import { canClientCancelAppointment } from "../lib/can-client-cancel-appointment"
import { CancelAppointmentDialog } from "./cancel-appointment-dialog"

export function ClientCancelAppointmentButton({
	appointment,
	appearance = "default",
}: {
	appointment: Appointment
	/** Compact red action used in the client transactions table. */
	appearance?: "default" | "row"
}) {
	const [open, setOpen] = useState(false)
	const cancel = useCancelAppointmentMutation()
	const previewQuery = useClientCancelPreviewQuery(appointment.id, open)

	if (!canClientCancelAppointment(appointment.status)) return null

	const preview = previewQuery.data

	async function handleConfirm(payload: { reason: string; reasonCode: string }) {
		try {
			await cancel.mutateAsync({
				id: appointment.id,
				reason: payload.reason,
				reasonCode: payload.reasonCode,
			})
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
				disabled={cancel.isPending}
				className={cn(
					appearance === "row" &&
						"bg-card h-9 shrink-0 gap-1.5 rounded-lg border-red-200 whitespace-nowrap text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
				)}
			>
				{appearance === "row" ? (
					<HugeiconsIcon icon={Cancel01Icon} className="size-4" aria-hidden />
				) : null}
				Cancel
			</Button>
			<CancelAppointmentDialog
				open={open}
				onOpenChange={setOpen}
				appointmentTitle={appointment.title}
				isPending={cancel.isPending || previewQuery.isLoading}
				isFirstFreeCancellation={preview?.isFirstFreeCancellation ?? true}
				cancellationFeePhp={preview?.cancellationFeePhp ?? 0}
				creditToTokenPhp={preview?.creditToTokenPhp ?? 0}
				creditToTokenTokens={preview?.creditToTokenTokens ?? 0}
				deferFeeToNextQuotePhp={preview?.deferFeeToNextQuotePhp ?? 0}
				onConfirm={handleConfirm}
			/>
		</>
	)
}

"use client"

import * as React from "react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { SecretaryCancelledAppointment } from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/core/components/ui/alert-dialog"
import { Button } from "@/core/components/ui/button"
import { DropdownMenuItem } from "@/core/components/ui/dropdown-menu"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useFinalizeSecretaryCancellationMutation } from "@/features/secretary/api/secretary.hooks"

export function SecretaryFinalizeCancellationButton({
	appointment,
	menuItem = false,
}: {
	appointment: SecretaryCancelledAppointment
	menuItem?: boolean
}) {
	const finalize = useFinalizeSecretaryCancellationMutation()
	const [reason, setReason] = React.useState("")

	function handleFinalize() {
		finalize.mutate(
			{
				appointmentId: appointment.id,
				...(reason.trim() ? { reason: reason.trim() } : {}),
			},
			{
				onSuccess: () => {
					toast.success("Appointment cancelled completely and moved to history.")
					setReason("")
				},
				onError: error => {
					toast.error(getOrpcMutationErrorMessage(error, "Could not finalize cancellation"))
				},
			}
		)
	}

	return (
		<AlertDialog>
			<AlertDialogTrigger
				render={
					menuItem ? (
						<DropdownMenuItem disabled={finalize.isPending} />
					) : (
						<Button type="button" size="sm" variant="destructive" disabled={finalize.isPending} />
					)
				}
			>
				<HugeiconsIcon
					icon={Cancel01Icon}
					className={menuItem ? "size-4" : "size-3.5"}
					aria-hidden="true"
				/>
				Cancel completely
			</AlertDialogTrigger>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Cancel appointment completely?</AlertDialogTitle>
					<AlertDialogDescription>
						This removes the appointment from the reassignment queue. The client will not be offered
						a replacement ENP, and any eligible payment or quote credit will be released.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<div className="space-y-2">
					<Label htmlFor={`secretary-cancel-reason-${appointment.id}`}>
						Internal note (optional)
					</Label>
					<Textarea
						id={`secretary-cancel-reason-${appointment.id}`}
						value={reason}
						onChange={event => setReason(event.target.value)}
						placeholder="Explain why this appointment will not be reassigned..."
						maxLength={1000}
					/>
				</div>
				<AlertDialogFooter>
					<AlertDialogCancel>Keep in Queue</AlertDialogCancel>
					<AlertDialogAction
						variant="destructive"
						onClick={handleFinalize}
						disabled={finalize.isPending}
					>
						{finalize.isPending ? "Cancelling..." : "Cancel completely"}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}

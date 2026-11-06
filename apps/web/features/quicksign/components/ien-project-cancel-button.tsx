"use client"

import { useState } from "react"
import { toast } from "sonner"

import type { QuicksignProject } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { DeclineDialog } from "@/features/appointments/components/decline-dialog"
import { useCancelInPersonQuicksignSessionMutation } from "@/features/quicksign/api/quicksign.hooks"

/** Zero-fee IEN reviews may not have a booking until the signing step is prepared. */
export function IenProjectCancelButton({
	project,
	onCancelled,
}: {
	project: QuicksignProject
	onCancelled: () => void
}) {
	const [open, setOpen] = useState(false)
	const cancel = useCancelInPersonQuicksignSessionMutation()
	if (
		["cancelled", "expired", "completed"].includes(project.status) ||
		project.completedAt ||
		project.signingComplete
	)
		return null
	async function confirm(payload: { reason: string; reasonCode: string }) {
		try {
			await cancel.mutateAsync({ id: project.id, ...payload })
			toast.success("Session cancelled")
			setOpen(false)
			onCancelled()
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not cancel session"))
		}
	}
	return (
		<>
			<Button
				type="button"
				size="sm"
				variant="destructive"
				disabled={cancel.isPending}
				onClick={() => setOpen(true)}
			>
				Cancel
			</Button>
			<DeclineDialog
				open={open}
				onOpenChange={setOpen}
				appointmentTitle={project.title}
				onConfirm={payload => void confirm(payload)}
				cancelMode
				sessionOnly
			/>
		</>
	)
}

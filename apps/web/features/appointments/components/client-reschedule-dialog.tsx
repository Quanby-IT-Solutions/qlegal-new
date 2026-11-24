"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	CLIENT_RESCHEDULE_AFTER_PAYMENT_POLICY,
	CLIENT_RESCHEDULE_BEFORE_PAYMENT,
	type Appointment,
} from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useClientRescheduleMutation } from "@/features/appointments/api/appointments.hooks"
import { ConsultationDateTimeFields } from "@/features/document-review/components/consultation-schedule-picker"

export function ClientRescheduleDialog({
	open,
	onOpenChange,
	appointment,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	appointment: Appointment | null
}) {
	const mutation = useClientRescheduleMutation()
	const [scheduledAt, setScheduledAt] = React.useState<string | null>(null)
	const [checkoutUrl, setCheckoutUrl] = React.useState<string | null>(null)
	const beforePayment =
		appointment?.status === "pending" || appointment?.status === "quote_sent"

	React.useEffect(() => {
		if (!open) return
		setScheduledAt(null)
		setCheckoutUrl(null)
	}, [open, appointment?.id])

	async function onSave() {
		if (!appointment || !scheduledAt) return
		try {
			const result = await mutation.mutateAsync({ id: appointment.id, scheduledAt })
			if (result.applied) {
				toast.success(result.message)
				onOpenChange(false)
				return
			}
			setCheckoutUrl(result.checkoutUrl)
			toast.message(result.message)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not reschedule"))
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="flex w-full max-w-[calc(100%-2rem)] flex-col overflow-x-hidden sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Reschedule</DialogTitle>
					<DialogDescription>
						{beforePayment ? CLIENT_RESCHEDULE_BEFORE_PAYMENT : CLIENT_RESCHEDULE_AFTER_PAYMENT_POLICY}
					</DialogDescription>
				</DialogHeader>
				{appointment ? (
					<div className="space-y-3">
						<ConsultationDateTimeFields
							id="client-reschedule"
							value={scheduledAt}
							onChange={setScheduledAt}
						/>
						{checkoutUrl ? (
							<a
								href={checkoutUrl}
								target="_blank"
								rel="noopener noreferrer"
								className={cn(buttonVariants())}
							>
								Pay 1 Qredit (PHP 50)
							</a>
						) : null}
						<DialogFooter>
							<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
								Close
							</Button>
							<Button
								type="button"
								disabled={!scheduledAt || mutation.isPending}
								onClick={() => void onSave()}
							>
								{mutation.isPending ? "Saving…" : beforePayment ? "Save new time" : "Continue to payment"}
							</Button>
						</DialogFooter>
					</div>
				) : null}
			</DialogContent>
		</Dialog>
	)
}

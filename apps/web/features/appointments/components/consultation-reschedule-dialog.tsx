"use client"

import * as React from "react"
import { toast } from "sonner"

import { ENP_RESCHEDULE_POLICY, type Appointment } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { useRescheduleConsultationMutation } from "@/features/appointments/api/appointments.hooks"
import { ConsultationDateTimeFields } from "@/features/document-review/components/consultation-schedule-picker"
import { formatConsultationSchedule } from "@/features/document-review/lib/consultation-schedule"

export function ConsultationRescheduleDialog({
	open,
	onOpenChange,
	appointment,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	appointment: Appointment | null
}) {
	const mutation = useRescheduleConsultationMutation()
	const [scheduledAt, setScheduledAt] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (!open || !appointment) return
		setScheduledAt(null)
	}, [open, appointment?.id])

	async function onSave() {
		if (!appointment || !scheduledAt) return
		try {
			await mutation.mutateAsync({ id: appointment.id, scheduledAt })
			toast.success("Consultation rescheduled")
			onOpenChange(false)
		} catch (error) {
			const message = error instanceof Error ? error.message : "Could not reschedule consultation"
			toast.error(message)
		}
	}

	const isLive = appointment?.status === "in_session"

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="flex w-full max-w-[calc(100%-2rem)] flex-col overflow-x-hidden sm:max-w-lg">
				<DialogHeader className="min-w-0 pr-8">
					<DialogTitle>Reschedule consultation</DialogTitle>
					<DialogDescription className="[overflow-wrap:anywhere] break-words">
						Pick a new meeting time
						{appointment?.title ? ` for ${appointment.title}` : ""}. {ENP_RESCHEDULE_POLICY}
					</DialogDescription>
				</DialogHeader>

				{appointment ? (
					<div className="w-full max-w-full min-w-0 space-y-3">
						{isLive ? (
							<div className="min-w-0 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm break-words text-amber-950 dark:text-amber-100">
								This consultation is in session. Saving a new schedule ends the live room and
								returns the appointment to confirmed so Start consultation opens for the new time.
							</div>
						) : null}
						<p className="text-muted-foreground text-xs">
							Current schedule:{" "}
							{formatConsultationSchedule(appointment.scheduledAt, appointment.durationMinutes)}
						</p>
						<ConsultationDateTimeFields
							id="consultation-reschedule"
							value={scheduledAt}
							onChange={setScheduledAt}
						/>
						{scheduledAt ? (
							<p className="border-primary/25 bg-primary/5 rounded-lg border px-3 py-2 text-sm font-medium">
								{formatConsultationSchedule(scheduledAt, appointment.durationMinutes)}
							</p>
						) : null}
						<DialogFooter className="gap-2 sm:justify-end">
							<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
								Cancel
							</Button>
							<Button
								type="button"
								disabled={!scheduledAt || mutation.isPending}
								onClick={() => void onSave()}
							>
								{mutation.isPending ? "Saving…" : "Save new time"}
							</Button>
						</DialogFooter>
					</div>
				) : null}
			</DialogContent>
		</Dialog>
	)
}

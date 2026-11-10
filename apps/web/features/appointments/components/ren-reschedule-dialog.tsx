"use client"

import * as React from "react"

import { ENP_RESCHEDULE_POLICY, type Appointment } from "@repo/contracts"

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Spinner } from "@/core/components/ui/spinner"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { RenSignerScheduleEditor } from "@/features/appointments/components/ren-signer-schedule-editor"
import { renRescheduleTargetAppointmentId } from "@/features/appointments/lib/can-enp-reschedule-ren"

export function RenRescheduleDialog({
	open,
	onOpenChange,
	appointment,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	appointment: Appointment | null
}) {
	const targetId = appointment ? renRescheduleTargetAppointmentId(appointment) : undefined
	const needsParentFetch = Boolean(
		appointment?.parentAppointmentId?.trim() &&
		appointment.parentAppointmentId.trim() !== appointment.id
	)
	const parentQ = useAppointmentQuery(needsParentFetch && open ? targetId : undefined)
	const editableAppointment: Appointment | null = needsParentFetch
		? ((parentQ.data as Appointment | undefined) ?? null)
		: appointment
	const isLive = editableAppointment?.status === "in_session"
	/** Shared-room REN keeps the live call open; only split child meetings end on reschedule. */
	const hasSplitChildren = (editableAppointment?.childAppointmentIds?.length ?? 0) > 0
	const liveEndsRoom = isLive && hasSplitChildren

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			{/* flex + sm:max-w-lg override DialogContent’s default grid / sm:max-w-sm so children can’t spill. */}
			<DialogContent className="flex w-full max-w-[calc(100%-2rem)] flex-col overflow-x-hidden sm:max-w-lg">
				<DialogHeader className="min-w-0 pr-8">
					<DialogTitle>Reschedule meeting</DialogTitle>
					<DialogDescription className="[overflow-wrap:anywhere] break-words">
						Update signer meeting times
						{editableAppointment?.title ? ` for ${editableAppointment.title}` : ""}.{" "}
						{ENP_RESCHEDULE_POLICY}
					</DialogDescription>
				</DialogHeader>

				{needsParentFetch && parentQ.isLoading ? (
					<div className="flex min-h-32 items-center justify-center">
						<Spinner className="size-6" />
					</div>
				) : needsParentFetch && parentQ.isError ? (
					<p className="text-destructive text-sm" role="alert">
						Could not load the parent appointment for rescheduling.
					</p>
				) : editableAppointment ? (
					<div className="w-full max-w-full min-w-0 space-y-3">
						{isLive && !liveEndsRoom ? (
							<div
								className="min-w-0 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-sm break-words text-sky-950 dark:text-sky-100"
								data-testid="ren-reschedule-live-keep-room-notice"
							>
								This meeting is already in session. Saving a new schedule updates signing times
								immediately so participants can sign without waiting for the original slot. The live
								room stays open.
							</div>
						) : null}
						{liveEndsRoom ? (
							<div
								className="min-w-0 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm break-words text-amber-950 dark:text-amber-100"
								data-testid="ren-reschedule-live-fee-notice"
							>
								This meeting is in session. Saving a new schedule ends the live room, returns the
								appointment to confirmed, charges <strong>1 Qredit</strong>, and Start meeting is
								available again only at the new signer schedule.
							</div>
						) : null}
						<RenSignerScheduleEditor
							appointment={editableAppointment}
							canEdit
							showLiveFeeNotice={false}
							className="sm:col-span-1"
						/>
					</div>
				) : null}
			</DialogContent>
		</Dialog>
	)
}

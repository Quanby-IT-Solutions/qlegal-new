"use client"

import * as React from "react"

import type { Appointment, QuicksignProject } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { ClientCancelAppointmentButton } from "@/features/appointments/components/client-cancel-appointment-button"
import { EnpCancelAppointmentButton } from "@/features/appointments/components/enp-cancel-appointment-button"

import { IenProjectCancelButton } from "./ien-project-cancel-button"
import { IenSessionRescheduleDialog } from "./ien-session-reschedule-dialog"

/** The review booking can be cancelled even while the signing project is still being plotted. */
export function IenSessionCancelActions({
	project,
	appointmentId,
	userId,
	onCancelled,
}: {
	project?: QuicksignProject
	appointmentId?: string | null
	userId?: string
	onCancelled: () => void
}) {
	const cancellationAppointmentId = project?.cancellationAppointmentId ?? appointmentId ?? undefined
	const appointmentQ = useAppointmentQuery(cancellationAppointmentId)
	const appointment = appointmentQ.data as Appointment | undefined
	const sessionAppointmentId = project?.appointmentId ?? appointmentId ?? undefined
	const sessionAppointmentQ = useAppointmentQuery(
		sessionAppointmentId && sessionAppointmentId !== cancellationAppointmentId
			? sessionAppointmentId
			: undefined
	)
	const sessionAppointment = (
		sessionAppointmentId === cancellationAppointmentId ? appointment : sessionAppointmentQ.data
	) as Appointment | undefined
	const [rescheduleOpen, setRescheduleOpen] = React.useState(false)
	const hasPendingSchedules = Boolean(
		sessionAppointment?.sessionSignerSlots?.some(
			(_, index) => !sessionAppointment?.sessionSignerSlotSigned?.[index]
		)
	)
	const canEnpReschedule = Boolean(
		!HIDE_SCHEDULE_TIMES &&
		sessionAppointment &&
		userId === sessionAppointment.enpId &&
		hasPendingSchedules &&
		!["ended", "cancelled", "declined"].includes(sessionAppointment.status)
	)
	const rescheduleAction =
		canEnpReschedule && sessionAppointment ? (
			<>
				<Button type="button" size="sm" variant="outline" onClick={() => setRescheduleOpen(true)}>
					Reschedule
				</Button>
				<IenSessionRescheduleDialog
					appointment={sessionAppointment}
					open={rescheduleOpen}
					onOpenChange={setRescheduleOpen}
				/>
			</>
		) : null
	if (!userId) return null
	if (!appointment) {
		// Do not fall back during a booking fetch/failure: its REN policy must remain authoritative.
		if (
			project &&
			!project.cancellationAppointmentId &&
			!appointmentId &&
			userId === project.ownerId
		) {
			return (
				<div className="flex flex-wrap items-center gap-2">
					{rescheduleAction}
					<IenProjectCancelButton project={project} onCancelled={onCancelled} />
				</div>
			)
		}
		return rescheduleAction ? (
			<div className="flex flex-wrap items-center gap-2">{rescheduleAction}</div>
		) : null
	}
	if (userId === appointment.enpId) {
		return (
			<div className="flex flex-wrap items-center gap-2">
				{rescheduleAction}
				<EnpCancelAppointmentButton appointment={appointment} onCancelled={onCancelled} />
			</div>
		)
	}
	if (userId === appointment.clientId) {
		return <ClientCancelAppointmentButton appointment={appointment} onCancelled={onCancelled} />
	}
	return rescheduleAction ? (
		<div className="flex flex-wrap items-center gap-2">{rescheduleAction}</div>
	) : null
}

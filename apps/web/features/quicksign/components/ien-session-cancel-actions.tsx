"use client"

import type { Appointment, QuicksignProject } from "@repo/contracts"

import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { ClientCancelAppointmentButton } from "@/features/appointments/components/client-cancel-appointment-button"
import { EnpCancelAppointmentButton } from "@/features/appointments/components/enp-cancel-appointment-button"

import { IenProjectCancelButton } from "./ien-project-cancel-button"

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
	const appointmentQ = useAppointmentQuery(
		project?.cancellationAppointmentId ?? appointmentId ?? undefined
	)
	const appointment = appointmentQ.data as Appointment | undefined
	if (!userId) return null
	if (!appointment) {
		// Do not fall back during a booking fetch/failure: its REN policy must remain authoritative.
		if (
			project &&
			!project.cancellationAppointmentId &&
			!appointmentId &&
			userId === project.ownerId
		) {
			return <IenProjectCancelButton project={project} onCancelled={onCancelled} />
		}
		return null
	}
	if (userId === appointment.enpId) {
		return <EnpCancelAppointmentButton appointment={appointment} onCancelled={onCancelled} />
	}
	if (userId === appointment.clientId) {
		return <ClientCancelAppointmentButton appointment={appointment} onCancelled={onCancelled} />
	}
	return null
}

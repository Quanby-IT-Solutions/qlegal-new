import { and, eq } from "drizzle-orm"

import { appointments, meetingSignatureRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

type IenAppointmentShape = {
	id: string
	kind: "standard" | "quicksign" | "commission_hearing"
	sessionMode: "remote" | "in_person" | "hybrid"
}

function isInPersonQuicksign(apt: Pick<IenAppointmentShape, "kind" | "sessionMode">): boolean {
	return apt.kind === "quicksign" && apt.sessionMode === "in_person"
}

async function isAssignedWitness(appointmentId: string, userId: string): Promise<boolean> {
	const [row] = await db
		.select({ id: meetingSignatureRequests.id })
		.from(meetingSignatureRequests)
		.where(
			and(
				eq(meetingSignatureRequests.appointmentId, appointmentId),
				eq(meetingSignatureRequests.signerUserId, userId),
				eq(meetingSignatureRequests.signerRole, "witness")
			)
		)
		.limit(1)
	return !!row
}

/**
 * True when the user is an assigned witness on an in-person QuickSign (IEN) appointment.
 * IEN witnesses often never join a LiveKit room, so session-room guest checks alone
 * are insufficient for appointment / lobby / presence access.
 */
export async function isIenQuicksignWitness(
	appointmentId: string,
	userId: string
): Promise<boolean> {
	const [apt] = await db
		.select({
			id: appointments.id,
			kind: appointments.kind,
			sessionMode: appointments.sessionMode,
		})
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)

	if (!apt || !isInPersonQuicksign(apt)) return false
	return isAssignedWitness(appointmentId, userId)
}

/** Same check when the appointment row is already loaded (avoids a second appointments query). */
export async function isIenQuicksignWitnessOnAppointment(
	apt: IenAppointmentShape,
	userId: string
): Promise<boolean> {
	if (!isInPersonQuicksign(apt)) return false
	return isAssignedWitness(apt.id, userId)
}

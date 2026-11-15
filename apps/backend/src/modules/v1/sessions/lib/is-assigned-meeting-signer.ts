import { and, eq } from "drizzle-orm"

import { meetingSignatureRequests, type appointments } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	isIenQuicksignToSignPartyOnAppointment,
	isIenQuicksignWitnessOnAppointment,
} from "./is-ien-quicksign-witness"

/** True when the user has any meeting signature request on this appointment. */
export async function isAssignedMeetingSignerOnAppointment(
	appointmentId: string,
	userId: string
): Promise<boolean> {
	const [row] = await db
		.select({ id: meetingSignatureRequests.id })
		.from(meetingSignatureRequests)
		.where(
			and(
				eq(meetingSignatureRequests.appointmentId, appointmentId),
				eq(meetingSignatureRequests.signerUserId, userId)
			)
		)
		.limit(1)
	return !!row
}

type AppointmentParticipantShape = Pick<
	typeof appointments.$inferSelect,
	"id" | "kind" | "sessionMode"
>

/**
 * IEN witnesses (no LiveKit room), assigned document signers, and IEN to-sign
 * principals listed on a QuickSign project by email may participate in meeting
 * signing APIs without being session-room guests.
 */
export async function isMeetingSigningParticipant(
	apt: AppointmentParticipantShape,
	userId: string
): Promise<boolean> {
	if (await isIenQuicksignWitnessOnAppointment(apt, userId)) return true
	if (await isAssignedMeetingSignerOnAppointment(apt.id, userId)) return true
	return isIenQuicksignToSignPartyOnAppointment(apt, userId)
}

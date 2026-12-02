import { and, desc, eq, isNull, or, type SQL } from "drizzle-orm"

import { appointments, livekitParticipantSessions, sessionRooms } from "@repo/db/schema"

import {
	isEnpLivekitParticipant,
	listLivekitRoomParticipants,
} from "@/services/livekit/livekit-room-participants"
import type { db } from "@/common/database/database.client"

/**
 * A LiveKit participant span belongs to the appointment's notary when the token
 * metadata tagged it `enp` or its identity is the ENP's user id. Pass the
 * `appointments.enpUserId` column for correlated queries, or the id itself.
 */
export function enpLivekitSpanCondition(enpUserId: string | typeof appointments.enpUserId): SQL {
	return or(
		eq(livekitParticipantSessions.participantRole, "enp"),
		eq(livekitParticipantSessions.participantUserId, enpUserId)
	) as SQL
}

type PresenceReader = Pick<typeof db, "select">

/**
 * True while the meeting's ENP has an open LiveKit connection (any tab).
 *
 * First reads the spans the LiveKit participant webhooks open and close. When no open
 * span exists (webhooks not delivered, delayed, or rejected), asks the LiveKit server
 * directly who is connected to the meeting's open room. That read is cached for a few
 * seconds and fails closed: any LiveKit error means "not present".
 */
export async function isEnpPresentInMeeting(
	reader: PresenceReader,
	appointmentId: string,
	enpUserId: string
): Promise<boolean> {
	const [row] = await reader
		.select({ id: livekitParticipantSessions.id })
		.from(livekitParticipantSessions)
		.where(
			and(
				eq(livekitParticipantSessions.appointmentId, appointmentId),
				eq(livekitParticipantSessions.open, true),
				enpLivekitSpanCondition(enpUserId)
			)
		)
		.limit(1)
	if (row) return true
	return isEnpConnectedToLivekitRoom(reader, appointmentId, enpUserId)
}

/** LiveKit server check for the appointment's current (not ended) session room. */
async function isEnpConnectedToLivekitRoom(
	reader: PresenceReader,
	appointmentId: string,
	enpUserId: string
): Promise<boolean> {
	const [room] = await reader
		.select({ livekitRoomName: sessionRooms.livekitRoomName })
		.from(sessionRooms)
		.where(and(eq(sessionRooms.appointmentId, appointmentId), isNull(sessionRooms.endedAt)))
		.orderBy(desc(sessionRooms.startedAt))
		.limit(1)
	if (!room?.livekitRoomName) return false
	const participants = await listLivekitRoomParticipants(room.livekitRoomName)
	return participants.some(participant => isEnpLivekitParticipant(participant, enpUserId))
}

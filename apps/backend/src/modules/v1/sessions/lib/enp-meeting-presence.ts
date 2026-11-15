import { and, eq, or, type SQL } from "drizzle-orm"

import { appointments, livekitParticipantSessions } from "@repo/db/schema"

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
 * True while the meeting's ENP has an open LiveKit connection (any tab). Spans are
 * opened and closed by the LiveKit participant webhooks, so this follows the ENP
 * leaving and rejoining within a few seconds.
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
	return Boolean(row)
}

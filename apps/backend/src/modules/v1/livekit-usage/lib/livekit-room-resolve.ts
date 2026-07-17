import { eq } from "drizzle-orm"

import { appointments, sessionRooms } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { parseAppointmentIdFromRoomName } from "./livekit-room-name"

export type ResolvedAppointmentRoom = {
	appointmentId: string
	sessionRoomId: string
	enpUserId: string
}

export { parseAppointmentIdFromRoomName }

export async function resolveAppointmentRoom(
	roomName: string
): Promise<ResolvedAppointmentRoom | null> {
	const appointmentId = parseAppointmentIdFromRoomName(roomName)
	if (!appointmentId) return null

	const [row] = await db
		.select({
			sessionRoomId: sessionRooms.id,
			appointmentId: sessionRooms.appointmentId,
			enpUserId: appointments.enpUserId,
		})
		.from(sessionRooms)
		.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
		.where(eq(sessionRooms.livekitRoomName, roomName))
		.limit(1)

	if (!row) return null
	return {
		appointmentId: row.appointmentId,
		sessionRoomId: row.sessionRoomId,
		enpUserId: row.enpUserId,
	}
}

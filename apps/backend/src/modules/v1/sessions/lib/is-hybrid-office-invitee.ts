import { and, eq } from "drizzle-orm"

import { sessionRoomGuestInvites, sessionRooms, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * Hybrid office (IEN) invitee: invited with presenceMode=in_person, even if they were
 * never inserted into session_room_guests (office parties do not join LiveKit).
 */
export async function isHybridOfficeInvitee(
	appointmentId: string,
	userId: string
): Promise<boolean> {
	const [byUser] = await db
		.select({ id: sessionRoomGuestInvites.id })
		.from(sessionRoomGuestInvites)
		.innerJoin(sessionRooms, eq(sessionRooms.id, sessionRoomGuestInvites.sessionRoomId))
		.where(
			and(
				eq(sessionRooms.appointmentId, appointmentId),
				eq(sessionRoomGuestInvites.inviteeUserId, userId),
				eq(sessionRoomGuestInvites.presenceMode, "in_person")
			)
		)
		.limit(1)
	if (byUser) return true

	const [user] = await db
		.select({ email: users.email })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	const emailNorm = user?.email?.trim().toLowerCase()
	if (!emailNorm) return false

	const [byEmail] = await db
		.select({ id: sessionRoomGuestInvites.id })
		.from(sessionRoomGuestInvites)
		.innerJoin(sessionRooms, eq(sessionRooms.id, sessionRoomGuestInvites.sessionRoomId))
		.where(
			and(
				eq(sessionRooms.appointmentId, appointmentId),
				eq(sessionRoomGuestInvites.inviteeEmail, emailNorm),
				eq(sessionRoomGuestInvites.presenceMode, "in_person")
			)
		)
		.limit(1)
	return Boolean(byEmail)
}

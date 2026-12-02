import { and, eq, isNull, or } from "drizzle-orm"

import { sessionRoomGuestInvites, sessionRooms, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

type GuestIntendedRole = "principal" | "witness"

function asGuestIntendedRole(value: string | null | undefined): GuestIntendedRole | null {
	return value === "principal" || value === "witness" ? value : null
}

/**
 * Signing role from the guest invite for this signed-in user on a session room.
 * Matches by account id, or by email when the invite is still unbound (sent before signup).
 * Used at lobby time when meetingSignatureRequests / quicksignSigners may not exist yet.
 */
export async function resolveGuestInviteIntendedRoleForUser(
	sessionRoomId: string,
	userId: string,
	opts?: {
		userEmail?: string | null
		/** Room-level default when the invite row has no intendedRole. */
		roomFallback?: string | null
	}
): Promise<GuestIntendedRole | null> {
	let userEmail = opts?.userEmail?.trim().toLowerCase() ?? ""
	if (!userEmail) {
		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		userEmail = user?.email?.trim().toLowerCase() ?? ""
	}

	const [invite] = await db
		.select({ intendedRole: sessionRoomGuestInvites.intendedRole })
		.from(sessionRoomGuestInvites)
		.where(
			and(
				eq(sessionRoomGuestInvites.sessionRoomId, sessionRoomId),
				userEmail
					? or(
							eq(sessionRoomGuestInvites.inviteeUserId, userId),
							and(
								isNull(sessionRoomGuestInvites.inviteeUserId),
								eq(sessionRoomGuestInvites.inviteeEmail, userEmail)
							)
						)
					: eq(sessionRoomGuestInvites.inviteeUserId, userId)
			)
		)
		.limit(1)

	if (!invite) return null
	return asGuestIntendedRole(invite.intendedRole) ?? asGuestIntendedRole(opts?.roomFallback)
}

/** Same as {@link resolveGuestInviteIntendedRoleForUser}, looking up the room by appointment. */
export async function resolveGuestInviteIntendedRoleForAppointment(
	appointmentId: string,
	userId: string,
	userEmail?: string | null
): Promise<GuestIntendedRole | null> {
	const [room] = await db
		.select({
			id: sessionRooms.id,
			guestInviteIntendedRole: sessionRooms.guestInviteIntendedRole,
		})
		.from(sessionRooms)
		.where(eq(sessionRooms.appointmentId, appointmentId))
		.limit(1)
	if (!room) return null

	return resolveGuestInviteIntendedRoleForUser(room.id, userId, {
		userEmail,
		roomFallback: room.guestInviteIntendedRole,
	})
}

import { and, eq, exists, or, sql } from "drizzle-orm"

import { appointments, sessionRoomGuestInvites, sessionRooms, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export type GuestInviteForUser = {
	appointmentId: string
	intendedRole: "principal" | "witness" | null
	appearanceMode: "in_person" | "remote" | null
}

/**
 * Guest invites on file for this signed-in user (by account id or account email).
 * Email match covers invites sent before the guest created an account.
 */
export async function listGuestInvitesForUser(userId: string): Promise<GuestInviteForUser[]> {
	const [user] = await db
		.select({ email: users.email })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	const emailNorm = user?.email?.trim().toLowerCase() ?? ""

	const rows = await db
		.select({
			appointmentId: sessionRooms.appointmentId,
			intendedRole: sessionRoomGuestInvites.intendedRole,
			appearanceMode: sessionRoomGuestInvites.appearanceMode,
		})
		.from(sessionRoomGuestInvites)
		.innerJoin(sessionRooms, eq(sessionRooms.id, sessionRoomGuestInvites.sessionRoomId))
		.where(
			emailNorm
				? or(
						eq(sessionRoomGuestInvites.inviteeUserId, userId),
						eq(sessionRoomGuestInvites.inviteeEmail, emailNorm)
					)
				: eq(sessionRoomGuestInvites.inviteeUserId, userId)
		)

	return rows.map(row => ({
		appointmentId: row.appointmentId,
		intendedRole:
			row.intendedRole === "principal" || row.intendedRole === "witness"
				? row.intendedRole
				: null,
		appearanceMode:
			row.appearanceMode === "in_person" || row.appearanceMode === "remote"
				? row.appearanceMode
				: null,
	}))
}

/** True when this user has a guest invite row for the appointment (id or email). */
export async function isGuestInviteeForAppointment(
	appointmentId: string,
	userId: string
): Promise<boolean> {
	const [user] = await db
		.select({ email: users.email })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	const emailNorm = user?.email?.trim().toLowerCase() ?? ""

	const [invite] = await db
		.select({ id: sessionRoomGuestInvites.id })
		.from(sessionRoomGuestInvites)
		.innerJoin(sessionRooms, eq(sessionRooms.id, sessionRoomGuestInvites.sessionRoomId))
		.where(
			and(
				eq(sessionRooms.appointmentId, appointmentId),
				emailNorm
					? or(
							eq(sessionRoomGuestInvites.inviteeUserId, userId),
							eq(sessionRoomGuestInvites.inviteeEmail, emailNorm)
						)
					: eq(sessionRoomGuestInvites.inviteeUserId, userId)
			)
		)
		.limit(1)

	return Boolean(invite)
}

/**
 * Correlated EXISTS for appointment list scope: rows where this user is an invited guest.
 * Joins `users` so invites that only stored an email still match after signup.
 */
export function guestInviteeAppointmentExists(userId: string) {
	return exists(
		db
			.select({ id: sql`1` })
			.from(sessionRoomGuestInvites)
			.innerJoin(sessionRooms, eq(sessionRooms.id, sessionRoomGuestInvites.sessionRoomId))
			.innerJoin(users, eq(users.id, userId))
			.where(
				and(
					eq(sessionRooms.appointmentId, appointments.id),
					or(
						eq(sessionRoomGuestInvites.inviteeUserId, userId),
						sql`lower(${sessionRoomGuestInvites.inviteeEmail}) = lower(${users.email})`
					)
				)
			)
	)
}

import { and, eq, or } from "drizzle-orm"

import { signerUsesIenSigningPath, type AppointmentSessionMode } from "@repo/contracts"
import { sessionRoomGuestInvites, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * Email invite on file for this signed-in user that entitles them to the video meeting
 * of this room. Matches the invite by account id, or by the account's email (invites sent
 * before the guest had an account carry only the email). On hybrid rooms only remote
 * (REN) invites count; in-person (IEN) signers never join the video meeting.
 */
export async function hasMeetingInviteForUser(
	sessionRoomId: string,
	userId: string,
	sessionMode: AppointmentSessionMode
): Promise<boolean> {
	const [user] = await db
		.select({ email: users.email })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	const emailNorm = user?.email?.trim().toLowerCase() ?? ""
	const [invite] = await db
		.select({ appearanceMode: sessionRoomGuestInvites.appearanceMode })
		.from(sessionRoomGuestInvites)
		.where(
			and(
				eq(sessionRoomGuestInvites.sessionRoomId, sessionRoomId),
				emailNorm
					? or(
							eq(sessionRoomGuestInvites.inviteeUserId, userId),
							eq(sessionRoomGuestInvites.inviteeEmail, emailNorm)
						)
					: eq(sessionRoomGuestInvites.inviteeUserId, userId)
			)
		)
		.limit(1)
	if (!invite) return false
	if (sessionMode === "hybrid") return invite.appearanceMode === "remote"
	return !signerUsesIenSigningPath(sessionMode, invite.appearanceMode ?? null)
}

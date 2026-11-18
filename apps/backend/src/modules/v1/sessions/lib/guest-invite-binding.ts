import { desc, eq, sql } from "drizzle-orm"

import { signerUsesIenSigningPath, type AppointmentSessionMode } from "@repo/contracts"
import { sessionRoomGuestInvites, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { hasMeetingInviteForUser } from "./has-meeting-invite-for-user"

/**
 * Binds a meeting guest invite link to the email it was sent to.
 *
 * The room's `?guest=` link token is shared by every invite on the room (each new invite
 * replaces it), so a valid token only proves the visitor holds *a* link for this meeting.
 * It is never enough on its own: the signed-in account must also be one of the room's
 * invitees, matched by account id or by the account's email. A different signed-in user
 * holding the link gets `guest_invite_wrong_account` and never a seat.
 */

export const GUEST_INVITE_ACCOUNT_MISMATCH_CODE = "GUEST_INVITE_ACCOUNT_MISMATCH"

export const GUEST_INVITE_ACCOUNT_MISMATCH_MESSAGE =
	"This invite was sent to a different email address. Sign out, then sign up or sign in with the invited email to join."

/** Trimmed, lowercased email; empty string when absent. */
export function normEmail(value: string | null | undefined): string {
	return (value ?? "").trim().toLowerCase()
}

/** `john@gmail.com` → `j***@gmail.com`. Undefined when the value is not a usable address. */
export function maskEmail(value: string | null | undefined): string | undefined {
	const email = normEmail(value)
	const at = email.lastIndexOf("@")
	if (at < 1 || at === email.length - 1) return undefined
	return `${email[0]}***${email.slice(at)}`
}

/** Same rule as `hasMeetingInviteForUser`: which invites lead into the video meeting. */
function inviteJoinsVideoMeeting(
	sessionMode: AppointmentSessionMode,
	appearanceMode: string | null
): boolean {
	if (sessionMode === "hybrid") return appearanceMode === "remote"
	return !signerUsesIenSigningPath(
		sessionMode,
		(appearanceMode as "in_person" | "remote" | null) ?? null
	)
}

export type GuestInviteBinding =
	| { kind: "match" }
	| {
			kind: "mismatch"
			/** Masked address of the invite this link most likely belongs to, when known. */
			invitedEmailMasked?: string
			/** Whether that address already has an account (sign in) or not (sign up). */
			inviteeHasAccount: boolean
	  }

/**
 * Whether the signed-in user is an invitee of this room's video meeting. On a mismatch,
 * describes the invite the shared link was last minted for (the room token is replaced on
 * every meeting invite), so the UI can tell the visitor which account to use.
 */
export async function checkGuestInviteBinding(args: {
	sessionRoomId: string
	userId: string
	sessionMode: AppointmentSessionMode
}): Promise<GuestInviteBinding> {
	if (await hasMeetingInviteForUser(args.sessionRoomId, args.userId, args.sessionMode)) {
		return { kind: "match" }
	}
	const hint = await loadLatestMeetingInviteHint(args.sessionRoomId, args.sessionMode)
	return { kind: "mismatch", ...hint }
}

async function loadLatestMeetingInviteHint(
	sessionRoomId: string,
	sessionMode: AppointmentSessionMode
): Promise<{ invitedEmailMasked?: string; inviteeHasAccount: boolean }> {
	const rows = await db
		.select({
			inviteeEmail: sessionRoomGuestInvites.inviteeEmail,
			inviteeUserId: sessionRoomGuestInvites.inviteeUserId,
			appearanceMode: sessionRoomGuestInvites.appearanceMode,
		})
		.from(sessionRoomGuestInvites)
		.where(eq(sessionRoomGuestInvites.sessionRoomId, sessionRoomId))
		.orderBy(desc(sessionRoomGuestInvites.updatedAt), desc(sessionRoomGuestInvites.createdAt))
		.limit(25)

	const row = rows.find(r => inviteJoinsVideoMeeting(sessionMode, r.appearanceMode ?? null))
	if (!row) return { inviteeHasAccount: false }

	const invitedEmailMasked = maskEmail(row.inviteeEmail)
	let inviteeHasAccount = Boolean(row.inviteeUserId)
	if (!inviteeHasAccount) {
		const emailNorm = normEmail(row.inviteeEmail)
		if (emailNorm) {
			const [user] = await db
				.select({ id: users.id })
				.from(users)
				.where(sql`lower(trim(${users.email})) = ${emailNorm}`)
				.limit(1)
			inviteeHasAccount = Boolean(user)
		}
	}
	return {
		...(invitedEmailMasked ? { invitedEmailMasked } : {}),
		inviteeHasAccount,
	}
}

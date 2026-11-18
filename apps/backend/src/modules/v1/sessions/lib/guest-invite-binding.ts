import { createHash, randomBytes } from "node:crypto"
import { and, desc, eq, isNull, or, sql } from "drizzle-orm"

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

export const GUEST_INVITE_BOUND_TO_OTHER_ACCOUNT_CODE = "GUEST_INVITE_BOUND_TO_OTHER_ACCOUNT"

export const GUEST_INVITE_BOUND_TO_OTHER_ACCOUNT_MESSAGE =
	"This invite has already been accepted by another account. Ask the notary to send a new invite."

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

/* -------------------------------------------------------------------------------------------- */
/* Per-invite link tokens                                                                        */
/* -------------------------------------------------------------------------------------------- */

/** SHA-256 hex of a raw invite link secret; only this is stored. */
export function hashGuestInviteToken(token: string): string {
	return createHash("sha256").update(token, "utf8").digest("hex")
}

/** A fresh per-invite link secret and the hash to store on the invite row. */
export function mintGuestInviteLinkToken(): { token: string; hash: string } {
	const token = randomBytes(32).toString("base64url")
	return { token, hash: hashGuestInviteToken(token) }
}

export type GuestInviteTokenRow = {
	id: string
	inviteeEmail: string
	inviteeUserId: string | null
	intendedRole: string | null
	appearanceMode: string | null
	inviteTokenExpiresAt: Date | null
	acceptedByUserId: string | null
}

/** The invite row whose own link secret is `token`, or null (room tokens never match here). */
export async function findGuestInviteByToken(
	sessionRoomId: string,
	token: string | null | undefined
): Promise<GuestInviteTokenRow | null> {
	const raw = token?.trim()
	if (!raw) return null
	const [row] = await db
		.select({
			id: sessionRoomGuestInvites.id,
			inviteeEmail: sessionRoomGuestInvites.inviteeEmail,
			inviteeUserId: sessionRoomGuestInvites.inviteeUserId,
			intendedRole: sessionRoomGuestInvites.intendedRole,
			appearanceMode: sessionRoomGuestInvites.appearanceMode,
			inviteTokenExpiresAt: sessionRoomGuestInvites.inviteTokenExpiresAt,
			acceptedByUserId: sessionRoomGuestInvites.acceptedByUserId,
		})
		.from(sessionRoomGuestInvites)
		.where(
			and(
				eq(sessionRoomGuestInvites.sessionRoomId, sessionRoomId),
				eq(sessionRoomGuestInvites.inviteTokenHash, hashGuestInviteToken(raw))
			)
		)
		.limit(1)
	return row ?? null
}

export type PerInviteTokenVerdict =
	| { kind: "match" }
	| { kind: "expired" }
	| { kind: "invalid" }
	| { kind: "mismatch"; invitedEmailMasked?: string; inviteeHasAccount: boolean }
	| { kind: "bound_to_other_account"; invitedEmailMasked?: string }

/**
 * Checks a per-invite link against the signed-in account. The link belongs to exactly one
 * email: a different account gets `mismatch` (with that email masked); the right email whose
 * seat is already held by another account gets `bound_to_other_account`.
 */
export async function evaluatePerInviteToken(
	row: GuestInviteTokenRow,
	caller: { userId: string; sessionMode: AppointmentSessionMode }
): Promise<PerInviteTokenVerdict> {
	if (row.inviteTokenExpiresAt && row.inviteTokenExpiresAt.getTime() < Date.now()) {
		return { kind: "expired" }
	}
	if (!inviteJoinsVideoMeeting(caller.sessionMode, row.appearanceMode ?? null)) {
		return { kind: "invalid" }
	}
	const invitedEmailMasked = maskEmail(row.inviteeEmail)
	const [user] = await db
		.select({ email: users.email })
		.from(users)
		.where(eq(users.id, caller.userId))
		.limit(1)
	const emailMatches = normEmail(user?.email) === normEmail(row.inviteeEmail)
	const idMatches = row.inviteeUserId === caller.userId
	if (!emailMatches && !idMatches) {
		return {
			kind: "mismatch",
			...(invitedEmailMasked ? { invitedEmailMasked } : {}),
			inviteeHasAccount: Boolean(row.inviteeUserId) || (await emailHasAccount(row.inviteeEmail)),
		}
	}
	const heldByOther =
		(row.inviteeUserId !== null && !idMatches) ||
		(row.acceptedByUserId !== null && row.acceptedByUserId !== caller.userId)
	if (heldByOther) {
		return {
			kind: "bound_to_other_account",
			...(invitedEmailMasked ? { invitedEmailMasked } : {}),
		}
	}
	return { kind: "match" }
}

/**
 * Binds the caller's invite on this room to their account when they join: sets
 * invitee_user_id / accepted_by_user_id and stamps accepted_at once. The update only applies
 * while the row is unbound or already bound to the caller, so a seat can never be taken over.
 * Returns false when the invite is held by another account.
 */
export async function bindGuestInviteOnJoin(args: {
	sessionRoomId: string
	userId: string
	inviteId?: string
}): Promise<boolean> {
	let inviteId = args.inviteId
	if (!inviteId) {
		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, args.userId))
			.limit(1)
		const emailNorm = normEmail(user?.email)
		const [row] = await db
			.select({ id: sessionRoomGuestInvites.id })
			.from(sessionRoomGuestInvites)
			.where(
				and(
					eq(sessionRoomGuestInvites.sessionRoomId, args.sessionRoomId),
					emailNorm
						? or(
								eq(sessionRoomGuestInvites.inviteeUserId, args.userId),
								eq(sessionRoomGuestInvites.inviteeEmail, emailNorm)
							)
						: eq(sessionRoomGuestInvites.inviteeUserId, args.userId)
				)
			)
			.orderBy(
				desc(sql`(${sessionRoomGuestInvites.inviteeUserId} = ${args.userId}) IS TRUE`),
				desc(sessionRoomGuestInvites.updatedAt)
			)
			.limit(1)
		inviteId = row?.id
	}
	// No invite row (e.g. a party on the roster): nothing to bind.
	if (!inviteId) return true

	const now = new Date()
	const bound = await db
		.update(sessionRoomGuestInvites)
		.set({
			inviteeUserId: args.userId,
			acceptedByUserId: args.userId,
			acceptedAt: sql`coalesce(${sessionRoomGuestInvites.acceptedAt}, ${now})`,
			updatedAt: now,
		})
		.where(
			and(
				eq(sessionRoomGuestInvites.id, inviteId),
				or(
					isNull(sessionRoomGuestInvites.inviteeUserId),
					eq(sessionRoomGuestInvites.inviteeUserId, args.userId)
				),
				or(
					isNull(sessionRoomGuestInvites.acceptedByUserId),
					eq(sessionRoomGuestInvites.acceptedByUserId, args.userId)
				)
			)
		)
		.returning({ id: sessionRoomGuestInvites.id })
	return bound.length > 0
}

async function emailHasAccount(email: string): Promise<boolean> {
	const emailNorm = normEmail(email)
	if (!emailNorm) return false
	const [user] = await db
		.select({ id: users.id })
		.from(users)
		.where(sql`lower(trim(${users.email})) = ${emailNorm}`)
		.limit(1)
	return Boolean(user)
}

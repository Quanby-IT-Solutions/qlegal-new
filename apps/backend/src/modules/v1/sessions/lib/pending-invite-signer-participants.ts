export const PENDING_INVITE_SIGNER_ID_PREFIX = "invite:"

export type GuestInviteForSignerList = {
	id: string
	inviteeEmail: string
	inviteeUserId: string | null
	intendedRole?: "principal" | "witness" | null
	appearanceMode?: "in_person" | "remote" | null
}

export type PendingInviteSignerParticipant = {
	userId: string
	displayName: string
	email: string
	role: "guest_signer"
	pendingJoin: true
	intendedSignerRole?: "principal" | "witness"
	appearanceMode?: "in_person" | "remote"
}

export function pendingInviteSignerUserId(inviteId: string): string {
	return `${PENDING_INVITE_SIGNER_ID_PREFIX}${inviteId}`
}

export function isPendingInviteSignerUserId(userId: string): boolean {
	return userId.startsWith(PENDING_INVITE_SIGNER_ID_PREFIX)
}

/**
 * Invites that are not yet a real user (no account / have not joined) still need
 * to appear in Select Signers — especially hybrid in-person guests who may never
 * enter the LiveKit room.
 */
export function pendingInviteSignerParticipants(args: {
	existingEmailsLower: Set<string>
	invites: GuestInviteForSignerList[]
	sessionMode: "remote" | "in_person" | "hybrid"
}): PendingInviteSignerParticipant[] {
	const out: PendingInviteSignerParticipant[] = []
	const seenEmails = new Set(args.existingEmailsLower)

	for (const invite of args.invites) {
		if (invite.inviteeUserId) continue
		const email = invite.inviteeEmail.trim().toLowerCase()
		if (!email || seenEmails.has(email)) continue
		seenEmails.add(email)

		const intendedSignerRole =
			invite.intendedRole === "principal" || invite.intendedRole === "witness"
				? invite.intendedRole
				: undefined
		const appearanceMode =
			invite.appearanceMode === "in_person" || invite.appearanceMode === "remote"
				? invite.appearanceMode
				: args.sessionMode === "hybrid"
					? "remote"
					: undefined

		out.push({
			userId: pendingInviteSignerUserId(invite.id),
			displayName: email,
			email,
			role: "guest_signer",
			pendingJoin: true,
			...(intendedSignerRole ? { intendedSignerRole } : {}),
			...(appearanceMode ? { appearanceMode } : {}),
		})
	}

	return out
}

/**
 * Auto-viewers on a pre-signed document are upload parties already marked pre_signed
 * (not the booking client). Session invites only resolve those emails to user ids —
 * unchecked guest invites are never enrolled just because they were invited to the room.
 */

export type PresignedAutoViewerRole = "principal" | "witness"

export type UploadPreSignedParty = {
	email: string
	role: PresignedAutoViewerRole
}

export type SessionGuestInviteForViewer = {
	email: string
	userId: string | null
}

/**
 * Build the auto-viewer userId → role map from upload pre_signed emails.
 * Invites may supply a userId for an upload email; they must not add new emails.
 */
export function resolvePresignedAutoViewerUserIds(args: {
	uploadPreSignedParties: ReadonlyArray<UploadPreSignedParty>
	toSignEmails: ReadonlySet<string>
	invites: ReadonlyArray<SessionGuestInviteForViewer>
	skipUserIds: ReadonlySet<string>
	/** Users resolved by email lookup (email → userId). */
	userIdByEmail?: ReadonlyMap<string, string>
}): Map<string, PresignedAutoViewerRole> {
	const byUserId = new Map<string, PresignedAutoViewerRole>()
	const emailRoles = new Map<string, PresignedAutoViewerRole>()

	for (const party of args.uploadPreSignedParties) {
		const email = party.email.trim().toLowerCase()
		if (!email || args.toSignEmails.has(email)) continue
		emailRoles.set(email, party.role)
	}

	for (const invite of args.invites) {
		const email = invite.email.trim().toLowerCase()
		if (!email || !emailRoles.has(email) || args.toSignEmails.has(email)) continue
		const userId = invite.userId?.trim() || null
		if (!userId || args.skipUserIds.has(userId) || byUserId.has(userId)) continue
		byUserId.set(userId, emailRoles.get(email) ?? "principal")
	}

	const userIdByEmail = args.userIdByEmail
	if (userIdByEmail) {
		for (const [email, role] of emailRoles) {
			const userId = userIdByEmail.get(email)
			if (!userId || args.skipUserIds.has(userId) || byUserId.has(userId)) continue
			byUserId.set(userId, role)
		}
	}

	return byUserId
}

/** Socket.IO event sent to one user when they are first added as a signer on an appointment. */
export const INVITATION_RECEIVED_EVENT = "invitation:received"

export type InvitationReceivedPayload = { appointmentId: string }

/**
 * Signers who held no signature request on the appointment before this save.
 * Re-saving the same list returns nothing, so re-saves never re-notify.
 */
export function selectNewlyInvitedSignerUserIds(args: {
	previousSignerUserIds: Iterable<string>
	nextSignerUserIds: Iterable<string>
	/** Users who must never be notified (the notary, who is added automatically). */
	excludeUserIds?: Iterable<string>
}): string[] {
	const previous = new Set(args.previousSignerUserIds)
	const excluded = new Set(args.excludeUserIds ?? [])
	const out = new Set<string>()
	for (const userId of args.nextSignerUserIds) {
		if (!userId || previous.has(userId) || excluded.has(userId)) continue
		out.add(userId)
	}
	return [...out]
}

export function emitInvitationReceived(
	events: { emitToUser(userId: string, event: string, data: unknown): void },
	appointmentId: string,
	userIds: Iterable<string>
): void {
	const payload: InvitationReceivedPayload = { appointmentId }
	for (const userId of userIds) {
		events.emitToUser(userId, INVITATION_RECEIVED_EVENT, payload)
	}
}

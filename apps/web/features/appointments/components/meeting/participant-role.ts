/**
 * True when a LiveKit participant is the session ENP: identity equals the
 * appointment ENP user id, or the token metadata carries `role: "enp"`.
 */
export function participantLooksLikeEnp(
	participant: { identity: string; metadata?: string },
	enpUserId: string | null | undefined
): boolean {
	if (enpUserId && participant.identity === enpUserId) return true
	if (!participant.metadata) return false
	try {
		const meta = JSON.parse(participant.metadata) as { role?: string }
		return meta.role === "enp"
	} catch {
		return false
	}
}

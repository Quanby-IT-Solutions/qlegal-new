/** Wait after the notary's last LiveKit connection leaves before auto-ending a finished REN. */
export const REN_NOTARIZED_ENP_LEFT_MS = 2 * 60 * 1000

export type RenEnpPresenceSpan = {
	participantUserId: string
	participantRole: string
	open: boolean
	leftAt: Date | null
}

/**
 * A finished remote session may auto-end only after every notary connection has been gone
 * for two minutes. An open notary connection, a recent leave, or an unfinished book keeps it open.
 */
export function isRenNotarizedEnpLeftEligible(
	input: {
		sessionMode: string
		status: string
		enbSigningStatus: string
		roomEndedAt: Date | null
		enpUserId: string
		spans: RenEnpPresenceSpan[]
	},
	now: Date
): boolean {
	if (input.status !== "in_session") return false
	if (input.sessionMode !== "remote") return false
	if (input.enbSigningStatus !== "completed") return false
	if (input.roomEndedAt) return false

	const enpSpans = input.spans.filter(
		span => span.participantRole === "enp" || span.participantUserId === input.enpUserId
	)
	if (enpSpans.some(span => span.open)) return false

	let latestLeftMs: number | null = null
	for (const span of enpSpans) {
		if (!span.leftAt) continue
		const leftMs = span.leftAt.getTime()
		if (latestLeftMs === null || leftMs > latestLeftMs) latestLeftMs = leftMs
	}
	if (latestLeftMs === null) return false
	return now.getTime() - latestLeftMs >= REN_NOTARIZED_ENP_LEFT_MS
}

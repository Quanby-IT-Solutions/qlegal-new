export type ActiveSessionCandidate = {
	appointmentId: string
	sessionRoomId: string
	meetingPausedAt: Date | null
}

export function activeSessionConflictMessage(
	candidate: ActiveSessionCandidate | null | undefined,
	currentSessionRoomId: string
): string | null {
	if (!candidate || candidate.sessionRoomId === currentSessionRoomId || candidate.meetingPausedAt) {
		return null
	}
	return "You are already in another active session. Leave it before joining this session."
}

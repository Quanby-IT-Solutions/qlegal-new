/**
 * Acknowledgment copy when the ENP ends a live session for non-ENP participants
 * (booking client or invited guest / witness).
 */
export const MEETING_ENDED_BY_ENP_COPY = {
	title: "The ENP ended the session",
	confirmLabel: "OK",
	client: {
		description:
			"You have been returned to your appointments. The ended session remains available here for follow-up actions and records.",
	},
	guest: {
		description:
			"You have been returned to your dashboard. This session is closed and no further action is needed here.",
	},
} as const

export function meetingEndedByEnpDescription(isGuestParticipant: boolean): string {
	return isGuestParticipant
		? MEETING_ENDED_BY_ENP_COPY.guest.description
		: MEETING_ENDED_BY_ENP_COPY.client.description
}

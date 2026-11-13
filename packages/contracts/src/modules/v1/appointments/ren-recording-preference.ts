import { sessionUsesVideoMeeting } from "./session-mode.js"

export type RenRecordingSessionMode = "remote" | "in_person" | "hybrid"

/**
 * Whether this participant must share tab/screen in a REN meeting.
 * Required only when they opted into recording (and the session is a video meeting).
 */
export function requireMeetingScreenShareForParticipant(input: {
	sessionMode: RenRecordingSessionMode
	appointmentPurpose?: "notarization" | "consultation" | null
	kind?: "standard" | "quicksign" | "commission_hearing" | null
	participantRole: "enp" | "client" | "guest" | string | null | undefined
	clientRecordingRequested?: boolean | null
	enpRecordingRequested?: boolean | null
	canShareScreen: boolean
}): boolean {
	if (!input.canShareScreen) return false
	if (input.kind === "commission_hearing") return false
	if (input.appointmentPurpose === "consultation") return false
	if (!sessionUsesVideoMeeting(input.sessionMode)) return false

	if (input.participantRole === "enp") return Boolean(input.enpRecordingRequested)
	if (input.participantRole === "client") return Boolean(input.clientRecordingRequested)
	return false
}

/** Start LiveKit room egress when either party opted into recording. */
export function shouldAutoStartRenRoomRecording(input: {
	sessionMode: RenRecordingSessionMode
	appointmentPurpose?: "notarization" | "consultation" | null
	kind?: "standard" | "quicksign" | "commission_hearing" | null
	clientRecordingRequested?: boolean | null
	enpRecordingRequested?: boolean | null
}): boolean {
	if (input.kind === "commission_hearing") return true
	if (input.appointmentPurpose === "consultation") return false
	if (!sessionUsesVideoMeeting(input.sessionMode)) return false
	return Boolean(input.clientRecordingRequested) || Boolean(input.enpRecordingRequested)
}

/**
 * Whether this viewer may list/download the session recording after the meeting.
 * A server recording belongs to the appointment, so either party's opt-in makes
 * the completed recording available to both appointment parties. When neither
 * flag is set (legacy appointments), ENP and client retain access; guests never do.
 */
export function canAccessRenSessionRecording(input: {
	sessionMode: RenRecordingSessionMode
	appointmentPurpose?: "notarization" | "consultation" | null
	kind?: "standard" | "quicksign" | "commission_hearing" | null
	viewerRole: "enp" | "client" | "guest" | string | null | undefined
	clientRecordingRequested?: boolean | null
	enpRecordingRequested?: boolean | null
}): boolean {
	if (input.kind === "commission_hearing") {
		return input.viewerRole === "enp" || input.viewerRole === "client"
	}
	if (input.appointmentPurpose === "consultation") return false
	if (!sessionUsesVideoMeeting(input.sessionMode)) return false

	const clientOpted = Boolean(input.clientRecordingRequested)
	const enpOpted = Boolean(input.enpRecordingRequested)

	// Pre-opt-in appointments: both flags default false — keep prior ENP+client access.
	if (!clientOpted && !enpOpted) {
		return input.viewerRole === "enp" || input.viewerRole === "client"
	}

	if (input.viewerRole === "enp" || input.viewerRole === "client") {
		return clientOpted || enpOpted
	}
	return false
}

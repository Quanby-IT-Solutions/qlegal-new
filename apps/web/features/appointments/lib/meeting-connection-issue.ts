/**
 * Maps join-token, lobby-check, and LiveKit errors onto the meeting connection
 * dialog: a short user-facing message, and whether the person should return to
 * the lobby or retry from this page.
 *
 * The API does not yet send a stable error code for these failures, so matching
 * is on the known oRPC messages from `sessions.service.ts` and media error names
 * from LiveKit / getUserMedia.
 */
export type MeetingConnectionIssueKind =
	| "media"
	| "location"
	| "liveness"
	| "identity"
	| "signer_slot"
	| "notarization_frozen"
	| "lobby"
	| "generic"

export type MeetingConnectionPrimaryAction = "retry" | "lobby"

export type MeetingConnectionIssue = {
	kind: MeetingConnectionIssueKind
	message: string
	primaryAction: MeetingConnectionPrimaryAction
}

export const MEETING_MEDIA_ISSUE_MESSAGE =
	"Check your camera and microphone permissions, then try again. Make sure a working camera and microphone are available on this device."

export const MEETING_LOCATION_ISSUE_MESSAGE =
	"Your location is not verified for this session. Complete the location check in the lobby, then enter the meeting."

export const MEETING_LIVENESS_ISSUE_MESSAGE =
	"Complete today's liveness check in the session lobby before joining the meeting."

export const MEETING_IDENTITY_ISSUE_MESSAGE =
	"Your identity is not verified, or your government ID has expired. Complete identity verification before joining this session."

export const MEETING_SIGNER_SLOT_ISSUE_MESSAGE =
	"It is not your signing time yet. Please wait until your scheduled turn to join."

export const MEETING_NOTARIZATION_FROZEN_ISSUE_MESSAGE =
	"Notarization is unavailable for this appointment right now. Contact support."

export const MEETING_LOBBY_REQUIRED_ISSUE_MESSAGE =
	"Open the session lobby first to finish readiness checks, then enter the meeting."

export const MEETING_GENERIC_CONNECTION_ISSUE_MESSAGE =
	"We could not open the video room. Check your connection and try again, or reopen the session lobby."

const MEDIA_ERROR_RE =
	/(could not start video source|notallowederror|notreadableerror|overconstrainederror|notfounderror|devicesnotfounderror|permissiondeniederror|trackstarterror|trackinvaliderror|deviceunsupportederror|getusermedia|mediadeviceserror|camera and microphone|microphone permission|camera permission|could not start audio source)/i

const TECHNICAL_ERROR_RE = /LIVEKIT_|SESSION_DEV_|\b[A-Z][A-Z0-9_]{5,}=|stack trace|ECONN|ENOENT/i

function normalizeError(error: string): string {
	return error.replace(/\s+/g, " ").trim()
}

function stripLobbyCheckPrefix(error: string): string {
	return error.replace(/^Lobby check failed:\s*[a-z_]+(?:\s*-\s*)?/i, "").trim()
}

function isUsableServerCopy(text: string): boolean {
	if (!text) return false
	if (TECHNICAL_ERROR_RE.test(text)) return false
	if (/^[a-z_]+$/.test(text)) return false
	return text.length >= 12
}

export function isLocationVerificationJoinError(error: string): boolean {
	return resolveMeetingConnectionIssue(error).kind === "location"
}

export function resolveMeetingConnectionIssue(error: string): MeetingConnectionIssue {
	const raw = normalizeError(error)
	const lobbyDetail = stripLobbyCheckPrefix(raw)
	const haystack = raw.toLowerCase()

	if (MEDIA_ERROR_RE.test(raw)) {
		return {
			kind: "media",
			message: MEETING_MEDIA_ISSUE_MESSAGE,
			primaryAction: "retry",
		}
	}

	if (
		/location not verified/i.test(raw) ||
		/lobby location check/i.test(raw) ||
		/complete the location verification/i.test(raw)
	) {
		return {
			kind: "location",
			message: MEETING_LOCATION_ISSUE_MESSAGE,
			primaryAction: "lobby",
		}
	}

	if (/liveness/i.test(raw)) {
		return {
			kind: "liveness",
			message: isUsableServerCopy(lobbyDetail) ? lobbyDetail : MEETING_LIVENESS_ISSUE_MESSAGE,
			primaryAction: "lobby",
		}
	}

	if (/notarization_unavailable/i.test(raw) || /notarization is unavailable/i.test(raw)) {
		return {
			kind: "notarization_frozen",
			message: isUsableServerCopy(lobbyDetail)
				? lobbyDetail
				: MEETING_NOTARIZATION_FROZEN_ISSUE_MESSAGE,
			primaryAction: "retry",
		}
	}

	if (/signer_slot_not_open/i.test(raw) || /not your signing time/i.test(raw)) {
		return {
			kind: "signer_slot",
			message:
				isUsableServerCopy(raw) && !/^Lobby check failed/i.test(raw)
					? raw
					: isUsableServerCopy(lobbyDetail)
						? lobbyDetail
						: MEETING_SIGNER_SLOT_ISSUE_MESSAGE,
			primaryAction: "retry",
		}
	}

	if (
		/identity_required/i.test(raw) ||
		/identity verification/i.test(raw) ||
		/government-issued id has expired/i.test(raw) ||
		/enp profile is required/i.test(raw) ||
		/client profile is required/i.test(raw)
	) {
		return {
			kind: "identity",
			message: isUsableServerCopy(lobbyDetail) ? lobbyDetail : MEETING_IDENTITY_ISSUE_MESSAGE,
			primaryAction: "lobby",
		}
	}

	if (
		/^Lobby check failed/i.test(raw) ||
		/open the session lobby first/i.test(raw) ||
		/missing join credentials/i.test(raw)
	) {
		const fromLobbyCheck = /^Lobby check failed/i.test(raw)
		return {
			kind: "lobby",
			message:
				fromLobbyCheck && isUsableServerCopy(lobbyDetail)
					? lobbyDetail
					: MEETING_LOBBY_REQUIRED_ISSUE_MESSAGE,
			primaryAction: "lobby",
		}
	}

	return {
		kind: "generic",
		message:
			isUsableServerCopy(raw) && !TECHNICAL_ERROR_RE.test(raw)
				? raw
				: MEETING_GENERIC_CONNECTION_ISSUE_MESSAGE,
		primaryAction: "retry",
	}
}

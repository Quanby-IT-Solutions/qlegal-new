import { describe, expect, it } from "vitest"

import {
	isLocationVerificationJoinError,
	MEETING_GENERIC_CONNECTION_ISSUE_MESSAGE,
	MEETING_IDENTITY_ISSUE_MESSAGE,
	MEETING_LOBBY_REQUIRED_ISSUE_MESSAGE,
	MEETING_LOCATION_ISSUE_MESSAGE,
	MEETING_MEDIA_ISSUE_MESSAGE,
	MEETING_NOTARIZATION_FROZEN_ISSUE_MESSAGE,
	resolveMeetingConnectionIssue,
} from "./meeting-connection-issue"

describe("resolveMeetingConnectionIssue", () => {
	it("keeps camera and microphone copy only for media capture failures", () => {
		expect(resolveMeetingConnectionIssue("Could not start video source")).toEqual({
			kind: "media",
			message: MEETING_MEDIA_ISSUE_MESSAGE,
			primaryAction: "retry",
		})
		expect(resolveMeetingConnectionIssue("NotAllowedError")).toMatchObject({
			kind: "media",
			primaryAction: "retry",
		})
		expect(resolveMeetingConnectionIssue("NotReadableError: device in use")).toMatchObject({
			kind: "media",
			primaryAction: "retry",
		})
		expect(resolveMeetingConnectionIssue("OverconstrainedError")).toMatchObject({ kind: "media" })
	})

	it("maps a missing lobby location check to lobby copy and a lobby action", () => {
		expect(
			resolveMeetingConnectionIssue(
				"Location not verified. Complete the lobby location check, then try again."
			)
		).toEqual({
			kind: "location",
			message: MEETING_LOCATION_ISSUE_MESSAGE,
			primaryAction: "lobby",
		})
		expect(
			isLocationVerificationJoinError(
				"Location not verified. Complete the lobby location check, then try again."
			)
		).toBe(true)
	})

	it("maps liveness lobby-check failures, including the identity_required wrapper", () => {
		const issue = resolveMeetingConnectionIssue(
			"Lobby check failed: identity_required - Complete today's liveness check in the session lobby before joining."
		)
		expect(issue.kind).toBe("liveness")
		expect(issue.primaryAction).toBe("lobby")
		expect(issue.message).toBe(
			"Complete today's liveness check in the session lobby before joining."
		)

		expect(
			resolveMeetingConnectionIssue(
				"Complete the session liveness check in the lobby before joining the meeting."
			)
		).toMatchObject({
			kind: "liveness",
			primaryAction: "lobby",
			message: "Complete the session liveness check in the lobby before joining the meeting.",
		})
	})

	it("maps unverified identity and an expired government ID", () => {
		expect(
			resolveMeetingConnectionIssue(
				"Lobby check failed: identity_required - Complete identity verification on your Profile before joining this meeting."
			)
		).toEqual({
			kind: "identity",
			message: "Complete identity verification on your Profile before joining this meeting.",
			primaryAction: "lobby",
		})
		expect(
			resolveMeetingConnectionIssue(
				"Lobby check failed: identity_required - Your government-issued ID has expired. Complete identity verification again with your renewed ID."
			)
		).toMatchObject({
			kind: "identity",
			primaryAction: "lobby",
			message:
				"Your government-issued ID has expired. Complete identity verification again with your renewed ID.",
		})
		expect(resolveMeetingConnectionIssue("identity_required")).toEqual({
			kind: "identity",
			message: MEETING_IDENTITY_ISSUE_MESSAGE,
			primaryAction: "lobby",
		})
	})

	it("keeps the scheduled-turn message for a signer slot that is not open yet", () => {
		const scheduled =
			"It is not your signing time yet. You can join from Dec 7, 2026, 9:00 PM (scheduled Dec 7, 2026, 9:00 PM)."
		expect(resolveMeetingConnectionIssue(scheduled)).toEqual({
			kind: "signer_slot",
			message: scheduled,
			primaryAction: "retry",
		})
		expect(resolveMeetingConnectionIssue("Lobby check failed: signer_slot_not_open")).toMatchObject(
			{
				kind: "signer_slot",
				message: "It is not your signing time yet. Please wait until your scheduled turn to join.",
				primaryAction: "retry",
			}
		)
	})

	it("maps a frozen notarization appointment", () => {
		expect(
			resolveMeetingConnectionIssue(
				"Lobby check failed: notarization_unavailable - Notarization is unavailable for this appointment right now. Contact support."
			)
		).toEqual({
			kind: "notarization_frozen",
			message: "Notarization is unavailable for this appointment right now. Contact support.",
			primaryAction: "retry",
		})
		expect(
			resolveMeetingConnectionIssue(
				"Notarization is unavailable for this appointment right now. Contact support."
			)
		).toMatchObject({
			kind: "notarization_frozen",
			message: MEETING_NOTARIZATION_FROZEN_ISSUE_MESSAGE,
		})
	})

	it("sends other lobby-check and missing-credential failures back to the lobby", () => {
		expect(resolveMeetingConnectionIssue("Lobby check failed: wrong_status")).toEqual({
			kind: "lobby",
			message: MEETING_LOBBY_REQUIRED_ISSUE_MESSAGE,
			primaryAction: "lobby",
		})
		expect(
			resolveMeetingConnectionIssue("Missing join credentials. Open the session lobby first.")
		).toEqual({
			kind: "lobby",
			message: MEETING_LOBBY_REQUIRED_ISSUE_MESSAGE,
			primaryAction: "lobby",
		})
		expect(
			resolveMeetingConnectionIssue(
				"Open the session lobby first, then try entering the meeting again."
			)
		).toMatchObject({ kind: "lobby", primaryAction: "lobby" })
	})

	it("uses a generic connection message when the failure is not a media or lobby check", () => {
		expect(resolveMeetingConnectionIssue("Meeting connection error.")).toEqual({
			kind: "generic",
			message: "Meeting connection error.",
			primaryAction: "retry",
		})
		expect(
			resolveMeetingConnectionIssue("LIVEKIT_URL is not set. SESSION_DEV_RELAX_IDENTITY=true")
		).toEqual({
			kind: "generic",
			message: MEETING_GENERIC_CONNECTION_ISSUE_MESSAGE,
			primaryAction: "retry",
		})
	})
})

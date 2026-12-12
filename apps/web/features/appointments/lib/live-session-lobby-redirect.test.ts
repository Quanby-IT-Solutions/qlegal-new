import { describe, expect, it } from "vitest"

import {
	isLobbyLocationStatusReadyForRedirect,
	shouldRedirectAppointmentDetailToLobby,
	shouldRedirectMeetingToLobby,
} from "./live-session-lobby-redirect"

const liveRemote = {
	status: "in_session" as const,
	sessionMode: "remote" as const,
	appointmentPurpose: "notarization" as const,
	kind: "standard" as const,
	clientId: "client_1",
	enpId: "enp_1",
	canRejoin: true,
	clientAppearanceMode: undefined,
	viewerIsGuestInvitee: false,
	viewerAppearanceMode: undefined,
}

function detail(
	overrides: Partial<Parameters<typeof shouldRedirectAppointmentDetailToLobby>[0]> = {}
) {
	return shouldRedirectAppointmentDetailToLobby({
		appointment: liveRemote,
		viewerUserId: "client_1",
		locationVerified: false,
		locationStatusReady: true,
		escapedFromLobby: false,
		...overrides,
	})
}

describe("shouldRedirectAppointmentDetailToLobby", () => {
	it("redirects a live remote booking client who has not finished the location check", () => {
		expect(detail()).toBe(true)
	})

	it("redirects the assigned ENP under the same conditions", () => {
		expect(detail({ viewerUserId: "enp_1" })).toBe(true)
	})

	it("keeps the assigned ENP on details while eDST still blocks Start/Enter REN", () => {
		expect(detail({ viewerUserId: "enp_1", edstStartBlocked: true })).toBe(false)
	})

	it("redirects a remote video guest signer who must join", () => {
		expect(
			detail({
				appointment: {
					...liveRemote,
					viewerIsGuestInvitee: true,
					clientId: "someone_else",
				},
				viewerUserId: "guest_1",
			})
		).toBe(true)
	})

	it("does not redirect when the location check is already done", () => {
		expect(detail({ locationVerified: true })).toBe(false)
	})

	it("waits until the lobby location status is known", () => {
		expect(detail({ locationStatusReady: false })).toBe(false)
	})

	it("does not redirect when the person opened details from the lobby", () => {
		expect(detail({ escapedFromLobby: true })).toBe(false)
	})

	it("does not redirect confirmed-but-not-started appointments", () => {
		expect(detail({ appointment: { ...liveRemote, status: "confirmed", canRejoin: false } })).toBe(
			false
		)
	})

	it("does not redirect completed, ended, or cancelled appointments", () => {
		expect(detail({ appointment: { ...liveRemote, status: "completed" } })).toBe(false)
		expect(detail({ appointment: { ...liveRemote, status: "ended" } })).toBe(false)
		expect(detail({ appointment: { ...liveRemote, status: "cancelled" } })).toBe(false)
	})

	it("does not redirect in-person IEN or a hybrid in-person booking client", () => {
		expect(
			detail({
				appointment: {
					...liveRemote,
					sessionMode: "in_person",
					kind: "quicksign",
				},
			})
		).toBe(false)
		expect(
			detail({
				appointment: {
					...liveRemote,
					sessionMode: "hybrid",
					clientAppearanceMode: "in_person",
				},
				viewerUserId: "client_1",
			})
		).toBe(false)
	})

	it("does not redirect consultations, even when they are remote and live", () => {
		expect(
			detail({
				appointment: { ...liveRemote, appointmentPurpose: "consultation" },
			})
		).toBe(false)
	})

	it("does not redirect admins or other non-participants", () => {
		expect(detail({ viewerUserId: "admin_1" })).toBe(false)
		expect(detail({ viewerUserId: null })).toBe(false)
	})

	it("does not redirect when the live session is no longer joinable", () => {
		expect(detail({ appointment: { ...liveRemote, canRejoin: false } })).toBe(false)
	})

	it("redirects a hybrid remote booking client", () => {
		expect(
			detail({
				appointment: {
					...liveRemote,
					sessionMode: "hybrid",
					clientAppearanceMode: "remote",
				},
			})
		).toBe(true)
	})
})

describe("shouldRedirectMeetingToLobby", () => {
	const readyUnverified = {
		isGuestInvite: false,
		isConsultation: false,
		canOpenMeeting: true,
		locationStatusReady: true,
		locationVerified: false,
		issueJoinLocationFailed: false,
	}

	it("redirects when the meeting has no recent allowed location verification", () => {
		expect(shouldRedirectMeetingToLobby(readyUnverified)).toBe(true)
	})

	it("does not redirect after the location check is complete", () => {
		expect(shouldRedirectMeetingToLobby({ ...readyUnverified, locationVerified: true })).toBe(false)
	})

	it("waits until the location status is known, unless join already failed on location", () => {
		expect(shouldRedirectMeetingToLobby({ ...readyUnverified, locationStatusReady: false })).toBe(
			false
		)
		expect(
			shouldRedirectMeetingToLobby({
				...readyUnverified,
				locationStatusReady: false,
				issueJoinLocationFailed: true,
			})
		).toBe(true)
	})

	it("does not redirect guest invitees, consultations, or unjoinable meetings", () => {
		expect(shouldRedirectMeetingToLobby({ ...readyUnverified, isGuestInvite: true })).toBe(false)
		expect(shouldRedirectMeetingToLobby({ ...readyUnverified, isConsultation: true })).toBe(false)
		expect(shouldRedirectMeetingToLobby({ ...readyUnverified, canOpenMeeting: false })).toBe(false)
	})

	it("does not redirect when a valid join payload already proves the lobby location gate", () => {
		expect(
			shouldRedirectMeetingToLobby({ ...readyUnverified, hasValidJoinPayload: true })
		).toBe(false)
	})
})

describe("isLobbyLocationStatusReadyForRedirect", () => {
	it("waits until a successful getLobbyStatus fetch has completed for this mount", () => {
		expect(
			isLobbyLocationStatusReadyForRedirect({
				isFetchedAfterMount: false,
				isSuccess: true,
			})
		).toBe(false)
		expect(
			isLobbyLocationStatusReadyForRedirect({
				isFetchedAfterMount: true,
				isSuccess: false,
			})
		).toBe(false)
		expect(
			isLobbyLocationStatusReadyForRedirect({
				isFetchedAfterMount: true,
				isSuccess: true,
			})
		).toBe(true)
	})
})

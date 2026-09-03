import { describe, expect, it } from "vitest"

import type { Appointment, MeetingPaymentStatus } from "@repo/contracts"

import {
	canAccessMeetingLobby,
	isMeetingDocumentUploadLocked,
	isMeetingScreenShareRequired,
	shouldRedirectEndedPrincipalLobby,
	shouldRedirectUnavailablePrincipalSessionRoute,
} from "./meeting-access"

function appointment(overrides: Partial<Appointment> = {}): Appointment {
	return {
		id: "apt_123",
		clientId: "client_123",
		clientName: "Maya Cruz",
		enpId: "enp_123",
		enpName: "Atty. Reyes",
		title: "Document notarization",
		description: null,
		status: "ended",
		scheduledAt: "2026-08-11T10:00:00.000Z",
		durationMinutes: 30,
		location: null,
		isVirtual: true,
		meetingUrl: null,
		notes: null,
		notarizationType: "acknowledgment",
		sessionMode: "remote",
		appointmentPurpose: "notarization",
		kind: "standard",
		declineReason: null,
		cancelledBy: null,
		cancelReasonCode: null,
		quoteSentAt: null,
		quoteNotes: null,
		quoteTotalPhp: null,
		bookingPaymentMethod: "online",
		confirmedAt: "2026-08-10T10:00:00.000Z",
		documentsCount: 1,
		canStart: false,
		canRejoin: false,
		enbSigningStatus: "not_started",
		enbSigningStartedAt: null,
		enbSigningCompletedAt: null,
		refundRequestStatus: null,
		releasedPaymentCredit: null,
		appliedSavedPaymentCredit: null,
		expectedSessionSignerCount: 2,
		sessionSignerRoles: ["enp", "principal"],
		createdAt: new Date("2026-08-10T09:00:00.000Z"),
		updatedAt: new Date("2026-08-10T09:00:00.000Z"),
		...overrides,
	}
}

function meetingPaymentStatus(
	overrides: Partial<MeetingPaymentStatus> = {}
): MeetingPaymentStatus {
	return {
		appointmentId: "apt_123",
		required: true,
		totalFeePhp: 100,
		breakdown: {
			notarialFeePhp: 100,
			convenienceFeePhp: 0,
			processingFeePhp: 0,
			vatPhp: 0,
			totalPhp: 100,
		},
		paid: true,
		paymentIntentId: null,
		status: "succeeded",
		qrCode: null,
		checkoutUrl: null,
		...overrides,
	}
}

describe("shouldRedirectEndedPrincipalLobby", () => {
	it("redirects an ended session lobby for the principal", () => {
		expect(shouldRedirectEndedPrincipalLobby(appointment(), "client_123")).toBe(true)
	})

	it("does not redirect the ENP from an ended session lobby", () => {
		expect(shouldRedirectEndedPrincipalLobby(appointment(), "enp_123")).toBe(false)
	})

	it("does not redirect active session lobbies", () => {
		expect(
			shouldRedirectEndedPrincipalLobby(appointment({ status: "in_session" }), "client_123")
		).toBe(false)
	})
})

describe("shouldRedirectUnavailablePrincipalSessionRoute", () => {
	it("redirects ended principal session routes", () => {
		expect(shouldRedirectUnavailablePrincipalSessionRoute(appointment(), "client_123")).toBe(true)
	})

	it("does not redirect ENP ended session routes", () => {
		expect(shouldRedirectUnavailablePrincipalSessionRoute(appointment(), "enp_123")).toBe(false)
	})
})

describe("canAccessMeetingLobby", () => {
	it("does not expose a LiveKit lobby for in-person IEN appointments", () => {
		expect(
			canAccessMeetingLobby(
				appointment({
					status: "confirmed",
					sessionMode: "in_person",
					kind: "quicksign",
				})
			)
		).toBe(false)
	})

	it("allows confirmed remote appointments to open the LiveKit lobby", () => {
		expect(canAccessMeetingLobby(appointment({ status: "confirmed", sessionMode: "remote" }))).toBe(
			true
		)
	})
})

describe("isMeetingScreenShareRequired", () => {
	const remoteNotarization = {
		kind: "standard" as const,
		sessionMode: "remote" as const,
		appointmentPurpose: "notarization" as const,
	}

	it("returns false when env flag is off", () => {
		expect(
			isMeetingScreenShareRequired({
				requireScreenShareEnv: false,
				...remoteNotarization,
			})
		).toBe(false)
	})

	it("returns true for remote notarization when env flag is on", () => {
		expect(
			isMeetingScreenShareRequired({
				requireScreenShareEnv: true,
				...remoteNotarization,
			})
		).toBe(true)
	})

	it("returns false for consultation even when env flag is on", () => {
		expect(
			isMeetingScreenShareRequired({
				requireScreenShareEnv: true,
				...remoteNotarization,
				appointmentPurpose: "consultation",
			})
		).toBe(false)
	})

	it("returns false for in-person even when env flag is on", () => {
		expect(
			isMeetingScreenShareRequired({
				requireScreenShareEnv: true,
				...remoteNotarization,
				sessionMode: "in_person",
			})
		).toBe(false)
	})

	it("returns false for commission hearings even when env flag is on", () => {
		expect(
			isMeetingScreenShareRequired({
				requireScreenShareEnv: true,
				...remoteNotarization,
				kind: "commission_hearing",
			})
		).toBe(false)
	})
})

describe("isMeetingDocumentUploadLocked", () => {
	it("locks notarization uploads after succeeded payment", () => {
		expect(isMeetingDocumentUploadLocked(meetingPaymentStatus())).toBe(true)
	})

	it("keeps consultation uploads open after payment", () => {
		expect(
			isMeetingDocumentUploadLocked(meetingPaymentStatus(), { isConsultation: true })
		).toBe(false)
	})
})

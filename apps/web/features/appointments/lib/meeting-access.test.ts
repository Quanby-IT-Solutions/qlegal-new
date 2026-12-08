import { describe, expect, it } from "vitest"

import type { Appointment } from "@repo/contracts"

import {
	appointmentSessionReturnPath,
	buildIenSignHref,
	canAccessMeetingLobby,
	ienInPersonReturnPath,
	isInPersonIenNotarizationAppointment,
	isInPersonQuicksignAppointment,
	isSessionEndedForReschedule,
	resolveDefaultIenSignDocumentFileId,
	resolveIenSignPathFromLobby,
	shouldExitLiveMeetingAfterSessionEnded,
	shouldRedirectEndedPrincipalLobby,
	shouldRedirectUnavailablePrincipalSessionRoute,
	viewerIsHybridIenBookingClient,
	viewerIsInPersonIenBookingClient,
	viewerSignsOnIenAsBookingClient,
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
		createdAt: new Date("2026-08-10T09:00:00.000Z"),
		updatedAt: new Date("2026-08-10T09:00:00.000Z"),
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

describe("shouldExitLiveMeetingAfterSessionEnded", () => {
	it("exits guests and principals when the session ended", () => {
		expect(
			shouldExitLiveMeetingAfterSessionEnded({ appointmentStatus: "ended", isEnp: false })
		).toBe(true)
	})

	it("keeps the ENP on the ended session panel", () => {
		expect(
			shouldExitLiveMeetingAfterSessionEnded({ appointmentStatus: "ended", isEnp: true })
		).toBe(false)
	})

	it("does not exit while the session is still live", () => {
		expect(
			shouldExitLiveMeetingAfterSessionEnded({ appointmentStatus: "in_session", isEnp: false })
		).toBe(false)
	})
})

describe("isSessionEndedForReschedule", () => {
	it("is true only for reschedule room closes", () => {
		expect(isSessionEndedForReschedule("rescheduled")).toBe(true)
		expect(isSessionEndedForReschedule("completed")).toBe(false)
		expect(isSessionEndedForReschedule(undefined)).toBe(false)
		expect(isSessionEndedForReschedule(null)).toBe(false)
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

	it("keeps hybrid lobby for the ENP but not for an IEN booking client", () => {
		const hybridIen = appointment({
			status: "confirmed",
			sessionMode: "hybrid",
			clientAppearanceMode: "in_person",
			kind: "quicksign",
		})
		expect(canAccessMeetingLobby(hybridIen)).toBe(true)
		expect(canAccessMeetingLobby(hybridIen, { viewerUserId: "enp_123" })).toBe(true)
		expect(canAccessMeetingLobby(hybridIen, { viewerUserId: "client_123" })).toBe(false)
		expect(viewerIsHybridIenBookingClient(hybridIen, "client_123")).toBe(true)
		expect(viewerIsHybridIenBookingClient(hybridIen, "enp_123")).toBe(false)
	})
})

describe("ienInPersonReturnPath", () => {
	it("sends the ENP to the IEN session workspace and others to the appointment", () => {
		expect(ienInPersonReturnPath({ isEnp: true, appointmentId: "apt_1" })).toBe("/ien-session")
		expect(ienInPersonReturnPath({ isEnp: false, appointmentId: "apt_1" })).toBe(
			"/appointments/apt_1"
		)
	})
})

describe("appointmentSessionReturnPath", () => {
	it("does not send in-person QuickSign participants to the video meeting route", () => {
		const appointment = { kind: "quicksign" as const, sessionMode: "in_person" as const }
		expect(
			appointmentSessionReturnPath({ appointmentId: "apt_1", appointment, isEnp: true })
		).toBe("/ien-session")
		expect(
			appointmentSessionReturnPath({ appointmentId: "apt_1", appointment, isEnp: false })
		).toBe("/appointments/apt_1")
	})

	it("sends hybrid /ien-sign finishers to appointment detail, not the LiveKit meeting", () => {
		expect(
			appointmentSessionReturnPath({
				appointmentId: "apt_1",
				appointment: { kind: "quicksign", sessionMode: "hybrid" },
				isEnp: false,
				fromIenSign: true,
			})
		).toBe("/appointments/apt_1")
		expect(
			appointmentSessionReturnPath({
				appointmentId: "apt_1",
				appointment: { kind: "quicksign", sessionMode: "hybrid" },
				isEnp: true,
				fromIenSign: true,
			})
		).toBe("/ien-session")
	})

	it("sends hybrid IEN booking clients to appointment detail even from /qsign-sign", () => {
		expect(
			appointmentSessionReturnPath({
				appointmentId: "apt_1",
				appointment: {
					kind: "quicksign",
					sessionMode: "hybrid",
					clientAppearanceMode: "in_person",
					clientId: "client_1",
				},
				isEnp: false,
				viewerUserId: "client_1",
			})
		).toBe("/appointments/apt_1")
	})

	it("keeps remote video sessions on the meeting route when not leaving /ien-sign", () => {
		expect(
			appointmentSessionReturnPath({
				appointmentId: "apt_1",
				appointment: { kind: "standard", sessionMode: "remote" },
				isEnp: false,
			})
		).toBe("/appointments/apt_1/meeting")
	})
})

describe("isInPersonQuicksignAppointment", () => {
	it("is true only for in-person QuickSign", () => {
		expect(
			isInPersonQuicksignAppointment(appointment({ kind: "quicksign", sessionMode: "in_person" }))
		).toBe(true)
		expect(
			isInPersonQuicksignAppointment(appointment({ kind: "quicksign", sessionMode: "remote" }))
		).toBe(false)
		expect(
			isInPersonQuicksignAppointment(appointment({ kind: "standard", sessionMode: "in_person" }))
		).toBe(false)
	})
})

describe("isInPersonIenNotarizationAppointment", () => {
	it("includes the paid in-person quote shell that is still kind=standard", () => {
		expect(
			isInPersonIenNotarizationAppointment(
				appointment({ kind: "standard", sessionMode: "in_person" })
			)
		).toBe(true)
		expect(
			isInPersonIenNotarizationAppointment(
				appointment({ kind: "quicksign", sessionMode: "in_person" })
			)
		).toBe(true)
	})

	it("excludes consultations, remote, and hybrid", () => {
		expect(
			isInPersonIenNotarizationAppointment(
				appointment({
					kind: "standard",
					sessionMode: "in_person",
					appointmentPurpose: "consultation",
				})
			)
		).toBe(false)
		expect(
			isInPersonIenNotarizationAppointment(appointment({ kind: "standard", sessionMode: "remote" }))
		).toBe(false)
		expect(
			isInPersonIenNotarizationAppointment(appointment({ kind: "standard", sessionMode: "hybrid" }))
		).toBe(false)
	})
})

describe("resolveIenSignPathFromLobby", () => {
	it("routes witnesses to ien-sign with role=witness", () => {
		expect(
			resolveIenSignPathFromLobby({
				appointmentId: "apt_1",
				documentFileId: "file_1",
				currentUserId: "witness_1",
				enpId: "enp_1",
				clientId: "client_1",
			})
		).toBe("/appointments/apt_1/ien-sign?documentFileId=file_1&role=witness")
	})

	it("routes the ENP and principal with the matching role", () => {
		expect(
			resolveIenSignPathFromLobby({
				appointmentId: "apt_1",
				documentFileId: "file_1",
				currentUserId: "enp_1",
				enpId: "enp_1",
				clientId: "client_1",
			})
		).toContain("role=enp")
		expect(
			resolveIenSignPathFromLobby({
				appointmentId: "apt_1",
				documentFileId: "file_1",
				currentUserId: "client_1",
				enpId: "enp_1",
				clientId: "client_1",
			})
		).toContain("role=principal")
	})
})

describe("isMeetingDocumentUploadLocked", () => {
	it("locks notarization uploads after succeeded payment", async () => {
		const { isMeetingDocumentUploadLocked } = await import("./meeting-access")
		expect(
			isMeetingDocumentUploadLocked({
				required: true,
				paid: true,
				status: "succeeded",
				amountPhp: 100,
				currency: "PHP",
				notarialFeePhp: 100,
				edstFeePhp: 0,
				paymentIntentId: null,
			})
		).toBe(true)
	})

	it("keeps consultation uploads open after payment", async () => {
		const { isMeetingDocumentUploadLocked } = await import("./meeting-access")
		expect(
			isMeetingDocumentUploadLocked(
				{
					required: true,
					paid: true,
					status: "succeeded",
					amountPhp: 100,
					currency: "PHP",
					notarialFeePhp: 100,
					edstFeePhp: 0,
					paymentIntentId: null,
				},
				{ isConsultation: true }
			)
		).toBe(false)
	})
})

describe("isMeetingNotarizedPdfLocked", () => {
	it("locks clients when fees are required and unpaid", async () => {
		const { isMeetingNotarizedPdfLocked } = await import("./meeting-access")
		expect(
			isMeetingNotarizedPdfLocked(
				{
					appointmentId: "apt-1",
					required: true,
					paid: false,
					totalFeePhp: 300,
					amountDuePhp: 300,
					bookingPaymentMethod: "online",
					status: null,
					paymentIntentId: null,
					qrCode: null,
					checkoutUrl: null,
					breakdown: {
						notarialFeePhp: 300,
						qreditsConsumed: 0,
						qreditsFeePhp: 0,
						convenienceFeePhp: 0,
						processingFeePhp: 0,
						vatPhp: 0,
						totalPhp: 300,
					},
				},
				false
			)
		).toBe(true)
	})

	it("unlocks billed retainers even when book fees remain on the quote", async () => {
		const { isMeetingNotarizedPdfLocked } = await import("./meeting-access")
		expect(
			isMeetingNotarizedPdfLocked(
				{
					appointmentId: "apt-1",
					required: true,
					paid: false,
					totalFeePhp: 300,
					amountDuePhp: 300,
					bookingPaymentMethod: "billed",
					status: null,
					paymentIntentId: null,
					qrCode: null,
					checkoutUrl: null,
					breakdown: {
						notarialFeePhp: 300,
						qreditsConsumed: 0,
						qreditsFeePhp: 0,
						convenienceFeePhp: 0,
						processingFeePhp: 0,
						vatPhp: 0,
						totalPhp: 300,
					},
				},
				false
			)
		).toBe(false)
	})

	it("unlocks cash bookings even when paid is still false mid-session", async () => {
		const { isMeetingNotarizedPdfLocked } = await import("./meeting-access")
		expect(
			isMeetingNotarizedPdfLocked(
				{
					appointmentId: "apt-1",
					required: true,
					paid: false,
					totalFeePhp: 300,
					amountDuePhp: 300,
					bookingPaymentMethod: "cash",
					status: null,
					paymentIntentId: null,
					qrCode: null,
					checkoutUrl: null,
					breakdown: {
						notarialFeePhp: 300,
						qreditsConsumed: 0,
						qreditsFeePhp: 0,
						convenienceFeePhp: 0,
						processingFeePhp: 0,
						vatPhp: 0,
						totalPhp: 300,
					},
				},
				false
			)
		).toBe(false)
	})

	it("unlocks waived / pro bono bookings without an online payment intent", async () => {
		const { isMeetingNotarizedPdfLocked } = await import("./meeting-access")
		expect(
			isMeetingNotarizedPdfLocked(
				{
					appointmentId: "apt-1",
					required: true,
					paid: true,
					totalFeePhp: 0,
					amountDuePhp: 0,
					bookingPaymentMethod: "waived",
					status: null,
					paymentIntentId: null,
					qrCode: null,
					checkoutUrl: null,
					breakdown: {
						notarialFeePhp: 0,
						qreditsConsumed: 0,
						qreditsFeePhp: 0,
						convenienceFeePhp: 0,
						processingFeePhp: 0,
						vatPhp: 0,
						totalPhp: 0,
					},
				},
				false
			)
		).toBe(false)
	})
})

describe("buildIenSignHref", () => {
	it("omits documentFileId when none is known (sign page resolves a default)", () => {
		expect(buildIenSignHref({ appointmentId: "apt_1", role: "principal" })).toBe(
			"/appointments/apt_1/ien-sign?role=principal"
		)
		expect(
			buildIenSignHref({ appointmentId: "apt_1", role: "principal", documentFileId: "  " })
		).toBe("/appointments/apt_1/ien-sign?role=principal")
	})

	it("includes documentFileId before role when known", () => {
		expect(
			buildIenSignHref({ appointmentId: "apt_1", role: "witness", documentFileId: "file 1" })
		).toBe("/appointments/apt_1/ien-sign?documentFileId=file+1&role=witness")
	})
})

describe("resolveDefaultIenSignDocumentFileId", () => {
	const attachments = [
		{ fileObjectId: "file-new", linkedAt: "2026-08-12T10:00:00.000Z" },
		{ fileObjectId: "file-old", linkedAt: "2026-08-10T10:00:00.000Z" },
	]

	it("hybrid IEN booking client falls back to the oldest appointment document", () => {
		expect(
			resolveDefaultIenSignDocumentFileId({
				isHybridIenBookingClient: true,
				assignedDocumentFileIds: [],
				attachments,
			})
		).toBe("file-old")
	})

	it("prefers a document assigned to the viewer", () => {
		expect(
			resolveDefaultIenSignDocumentFileId({
				isHybridIenBookingClient: true,
				assignedDocumentFileIds: ["file-new"],
				attachments,
			})
		).toBe("file-new")
		expect(
			resolveDefaultIenSignDocumentFileId({
				isHybridIenBookingClient: true,
				assignedDocumentFileIds: ["file-a", "file-b"],
				attachments,
			})
		).toBe("file-a")
	})

	it("other signers resolve only a single assigned document", () => {
		expect(
			resolveDefaultIenSignDocumentFileId({
				isHybridIenBookingClient: false,
				assignedDocumentFileIds: ["file-a", "file-a"],
				attachments,
			})
		).toBe("file-a")
		expect(
			resolveDefaultIenSignDocumentFileId({
				isHybridIenBookingClient: false,
				assignedDocumentFileIds: ["file-a", "file-b"],
				attachments,
			})
		).toBeNull()
		expect(
			resolveDefaultIenSignDocumentFileId({
				isHybridIenBookingClient: false,
				assignedDocumentFileIds: [],
				attachments,
			})
		).toBeNull()
	})

	it("hybrid in-person guests wait for an assigned document instead of falling back", () => {
		// /ien-sign no longer opts guests into the fallback: the server refuses their
		// attestation until the notary assigns them.
		expect(
			resolveDefaultIenSignDocumentFileId({
				isHybridIenBookingClient: false,
				allowAppointmentDocumentFallback: false,
				assignedDocumentFileIds: [],
				attachments,
			})
		).toBeNull()
		expect(
			resolveDefaultIenSignDocumentFileId({
				isHybridIenBookingClient: false,
				allowAppointmentDocumentFallback: false,
				assignedDocumentFileIds: ["file-new"],
				attachments,
			})
		).toBe("file-new")
	})

	it("an explicit fallback opt-in still uses the oldest appointment document", () => {
		expect(
			resolveDefaultIenSignDocumentFileId({
				isHybridIenBookingClient: false,
				allowAppointmentDocumentFallback: true,
				assignedDocumentFileIds: [],
				attachments,
			})
		).toBe("file-old")
		expect(
			resolveDefaultIenSignDocumentFileId({
				isHybridIenBookingClient: false,
				allowAppointmentDocumentFallback: true,
				assignedDocumentFileIds: ["file-new"],
				attachments,
			})
		).toBe("file-new")
	})

	it("returns null when the hybrid client has no documents yet", () => {
		expect(
			resolveDefaultIenSignDocumentFileId({
				isHybridIenBookingClient: true,
				assignedDocumentFileIds: [],
				attachments: [{ fileObjectId: "  " }],
			})
		).toBeNull()
	})

	it("keeps list order when link times are missing", () => {
		expect(
			resolveDefaultIenSignDocumentFileId({
				isHybridIenBookingClient: true,
				assignedDocumentFileIds: [],
				attachments: [{ fileObjectId: "file-1" }, { fileObjectId: "file-2" }],
			})
		).toBe("file-1")
	})
})

describe("viewerIsInPersonIenBookingClient", () => {
	const inPerson = () => appointment({ sessionMode: "in_person", kind: "quicksign" })

	it("is true for the booking client of a pure in-person IEN notarization", () => {
		expect(viewerIsInPersonIenBookingClient(inPerson(), "client_123")).toBe(true)
		expect(viewerSignsOnIenAsBookingClient(inPerson(), "client_123")).toBe(true)
	})

	it("also covers the paid in-person quote shell that is still kind standard", () => {
		expect(
			viewerIsInPersonIenBookingClient(
				appointment({ sessionMode: "in_person", kind: "standard" }),
				"client_123"
			)
		).toBe(true)
	})

	it("is false for another viewer, a consultation, or remote and hybrid bookings", () => {
		expect(viewerIsInPersonIenBookingClient(inPerson(), "enp_123")).toBe(false)
		expect(viewerIsInPersonIenBookingClient(inPerson(), null)).toBe(false)
		expect(
			viewerIsInPersonIenBookingClient(
				appointment({
					sessionMode: "in_person",
					kind: "quicksign",
					appointmentPurpose: "consultation",
				}),
				"client_123"
			)
		).toBe(false)
		expect(viewerIsInPersonIenBookingClient(appointment(), "client_123")).toBe(false)
		expect(
			viewerIsInPersonIenBookingClient(appointment({ sessionMode: "hybrid" }), "client_123")
		).toBe(false)
	})

	it("keeps the hybrid in-person client signing on IEN too", () => {
		const hybrid = appointment({ sessionMode: "hybrid", clientAppearanceMode: "in_person" })
		expect(viewerSignsOnIenAsBookingClient(hybrid, "client_123")).toBe(true)
		expect(viewerSignsOnIenAsBookingClient(appointment(), "client_123")).toBe(false)
	})
})

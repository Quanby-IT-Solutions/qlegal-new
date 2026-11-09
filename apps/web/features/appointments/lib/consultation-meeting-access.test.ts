import { describe, expect, it } from "vitest"

import {
	canUploadMeetingDocuments,
	isConsultationEndSessionBlocked,
	sessionEndedPanelContent,
} from "./consultation-meeting-access"

describe("canUploadMeetingDocuments", () => {
	it("allows ENP and client on consultation", () => {
		expect(
			canUploadMeetingDocuments({
				isConsultation: true,
				isEnp: false,
				isClient: true,
				isGuestParticipant: false,
			})
		).toBe(true)
		expect(
			canUploadMeetingDocuments({
				isConsultation: true,
				isEnp: true,
				isClient: false,
				isGuestParticipant: false,
			})
		).toBe(true)
	})

	it("blocks guests on consultation", () => {
		expect(
			canUploadMeetingDocuments({
				isConsultation: true,
				isEnp: false,
				isClient: true,
				isGuestParticipant: true,
			})
		).toBe(false)
	})

	it("blocks ENP and client uploads during notarization REN sessions", () => {
		expect(
			canUploadMeetingDocuments({
				isConsultation: false,
				isEnp: true,
				isClient: false,
				isGuestParticipant: false,
			})
		).toBe(false)
		expect(
			canUploadMeetingDocuments({
				isConsultation: false,
				isEnp: false,
				isClient: true,
				isGuestParticipant: false,
			})
		).toBe(false)
	})
})

describe("isConsultationEndSessionBlocked", () => {
	it("never blocks end session for consultation", () => {
		expect(
			isConsultationEndSessionBlocked({
				isConsultation: true,
				enbSigningBlocked: true,
			})
		).toBe(false)
	})

	it("defers to ENB gate for notarization", () => {
		expect(
			isConsultationEndSessionBlocked({
				isConsultation: false,
				enbSigningBlocked: true,
			})
		).toBe(true)
		expect(
			isConsultationEndSessionBlocked({
				isConsultation: false,
				enbSigningBlocked: false,
			})
		).toBe(false)
	})
})

describe("sessionEndedPanelContent", () => {
	it("uses consultation copy without notarial-book CTA", () => {
		const content = sessionEndedPanelContent(true)
		expect(content.showNotarialBookCta).toBe(false)
		expect(content.nextSteps).toEqual([
			"This consultation session is complete.",
			"Receipt and session details stay available on the appointment.",
			"You can review this completed session from your appointments.",
		])
		expect(content.nextSteps.join(" ")).not.toMatch(/notariz/i)
		expect(content.nextSteps.join(" ")).not.toMatch(/notarial book/i)
	})

	it("keeps notarization copy and notarial-book CTA", () => {
		const content = sessionEndedPanelContent(false)
		expect(content.showNotarialBookCta).toBe(true)
		expect(content.nextSteps.join(" ")).toMatch(/notarial acts/)
		expect(content.nextSteps.join(" ")).toMatch(/notarized PDFs/)
	})
})

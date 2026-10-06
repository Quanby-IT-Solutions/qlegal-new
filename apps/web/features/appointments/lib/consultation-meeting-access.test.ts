import { describe, expect, it } from "vitest"

import {
	canUploadMeetingDocuments,
	isConsultationEndSessionBlocked,
	principalSessionEndedPanelContent,
	sessionEndedPanelContent,
} from "./consultation-meeting-access"

describe("canUploadMeetingDocuments", () => {
	it("allows ENP and client on consultation even when documents already exist", () => {
		expect(
			canUploadMeetingDocuments({
				isConsultation: true,
				isEnp: false,
				isClient: true,
				isGuestParticipant: false,
				documentCount: 3,
			})
		).toBe(true)
		expect(
			canUploadMeetingDocuments({
				isConsultation: true,
				isEnp: true,
				isClient: false,
				isGuestParticipant: false,
				documentCount: 3,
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
				documentCount: 0,
			})
		).toBe(false)
	})

	it("keeps notarization principal limited to empty docs list", () => {
		expect(
			canUploadMeetingDocuments({
				isConsultation: false,
				isEnp: false,
				isClient: true,
				isGuestParticipant: false,
				documentCount: 1,
			})
		).toBe(false)
		expect(
			canUploadMeetingDocuments({
				isConsultation: false,
				isEnp: false,
				isClient: true,
				isGuestParticipant: false,
				documentCount: 0,
			})
		).toBe(true)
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

describe("principalSessionEndedPanelContent", () => {
	it("uses consultation copy without the Notarized CTA", () => {
		const content = principalSessionEndedPanelContent(true)
		expect(content.showNotarizedCta).toBe(false)
		expect(content.nextSteps.join(" ")).not.toMatch(/notariz/i)
	})

	it("points notarization principals to their notarized documents", () => {
		const content = principalSessionEndedPanelContent(false)
		expect(content.showNotarizedCta).toBe(true)
		expect(content.nextSteps.join(" ")).toMatch(/Notarized/)
		expect(content.nextSteps.join(" ")).not.toMatch(/notarial registry/)
	})
})

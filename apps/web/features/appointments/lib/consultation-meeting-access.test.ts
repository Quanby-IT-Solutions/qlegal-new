import { describe, expect, it } from "vitest"

import {
	canUploadMeetingDocuments,
	isConsultationEndSessionBlocked,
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

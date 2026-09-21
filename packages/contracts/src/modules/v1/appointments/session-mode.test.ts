import { describe, expect, it } from "vitest"

import {
	PRINCIPAL_SELECTABLE_SESSION_MODES,
	defaultSignerAppearance,
	isPrincipalSelectableSessionMode,
	resolveClientRecordingRequested,
	sessionIsInPersonOnly,
	sessionSupportsClientRecording,
	sessionUsesVideoMeeting,
} from "./session-mode.js"

describe("sessionUsesVideoMeeting", () => {
	it("is true for remote and hybrid", () => {
		expect(sessionUsesVideoMeeting("remote")).toBe(true)
		expect(sessionUsesVideoMeeting("hybrid")).toBe(true)
		expect(sessionUsesVideoMeeting("in_person")).toBe(false)
	})
})

describe("sessionIsInPersonOnly", () => {
	it("is true only for in-person", () => {
		expect(sessionIsInPersonOnly("in_person")).toBe(true)
		expect(sessionIsInPersonOnly("remote")).toBe(false)
		expect(sessionIsInPersonOnly("hybrid")).toBe(false)
	})
})

describe("defaultSignerAppearance", () => {
	it("follows the appointment mode for IEN and REN", () => {
		expect(defaultSignerAppearance({ sessionMode: "in_person", isAppointmentClient: false })).toBe(
			"in_person"
		)
		expect(defaultSignerAppearance({ sessionMode: "remote", isAppointmentClient: true })).toBe(
			"remote"
		)
	})

	it("defaults hybrid clients in-office and guests remote", () => {
		expect(defaultSignerAppearance({ sessionMode: "hybrid", isAppointmentClient: true })).toBe(
			"in_person"
		)
		expect(defaultSignerAppearance({ sessionMode: "hybrid", isAppointmentClient: false })).toBe(
			"remote"
		)
		expect(
			defaultSignerAppearance({
				sessionMode: "hybrid",
				isAppointmentClient: false,
				isEnp: true,
			})
		).toBe("in_person")
	})
})

describe("PRINCIPAL_SELECTABLE_SESSION_MODES", () => {
	it("offers remote and in-person, and hides hybrid from the client", () => {
		expect([...PRINCIPAL_SELECTABLE_SESSION_MODES]).toEqual(["remote", "in_person"])
		expect(isPrincipalSelectableSessionMode("remote")).toBe(true)
		expect(isPrincipalSelectableSessionMode("in_person")).toBe(true)
		expect(isPrincipalSelectableSessionMode("hybrid")).toBe(false)
	})

	it("still treats hybrid as a valid server-side session mode", () => {
		expect(sessionUsesVideoMeeting("hybrid")).toBe(true)
		expect(sessionSupportsClientRecording("hybrid")).toBe(true)
	})
})

describe("resolveClientRecordingRequested", () => {
	it("keeps the client's answer for a video session", () => {
		expect(resolveClientRecordingRequested({ sessionMode: "remote", requested: true })).toBe(true)
		expect(resolveClientRecordingRequested({ sessionMode: "remote", requested: false })).toBe(false)
		expect(resolveClientRecordingRequested({ sessionMode: "hybrid", requested: true })).toBe(true)
	})

	it("sends false for an in-person session, whatever the client last answered", () => {
		expect(resolveClientRecordingRequested({ sessionMode: "in_person", requested: true })).toBe(
			false
		)
	})

	it("treats an unanswered preference as declined rather than omitted", () => {
		expect(resolveClientRecordingRequested({ sessionMode: "remote", requested: null })).toBe(false)
		expect(resolveClientRecordingRequested({ sessionMode: "remote", requested: undefined })).toBe(
			false
		)
	})
})

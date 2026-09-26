import { describe, expect, it } from "vitest"

import {
	defaultSignerAppearance,
	resolveClientAppearanceModeForSession,
	sessionIsInPersonOnly,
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

	it("honors the booking principal hybrid appearance preference", () => {
		expect(
			defaultSignerAppearance({
				sessionMode: "hybrid",
				isAppointmentClient: true,
				clientPreferredAppearance: "remote",
			})
		).toBe("remote")
		expect(
			defaultSignerAppearance({
				sessionMode: "hybrid",
				isAppointmentClient: true,
				clientPreferredAppearance: "in_person",
			})
		).toBe("in_person")
	})
})

describe("resolveClientAppearanceModeForSession", () => {
	it("stores null outside hybrid", () => {
		expect(
			resolveClientAppearanceModeForSession({
				sessionMode: "remote",
				preferred: "in_person",
			})
		).toBeNull()
		expect(
			resolveClientAppearanceModeForSession({
				sessionMode: "in_person",
				preferred: "remote",
			})
		).toBeNull()
	})

	it("defaults hybrid principals to in-person when unset", () => {
		expect(resolveClientAppearanceModeForSession({ sessionMode: "hybrid" })).toBe("in_person")
		expect(
			resolveClientAppearanceModeForSession({ sessionMode: "hybrid", preferred: "remote" })
		).toBe("remote")
	})
})

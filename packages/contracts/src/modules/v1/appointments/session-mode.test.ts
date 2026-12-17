import { describe, expect, it } from "vitest"

import {
	appointmentSupportsIenSigning,
	defaultSignerAppearance,
	resolveClientAppearanceModeForSession,
	resolveEnpAppearance,
	sessionIsInPersonOnly,
	sessionUsesVideoMeeting,
	shouldEnforceIenProximityGate,
	signerUsesIenSigningPath,
	signerUsesVideoMeeting,
} from "./session-mode.js"

describe("resolveEnpAppearance", () => {
	it("forces the ENP onto video when any signer is remote", () => {
		expect(
			resolveEnpAppearance({ enpChoice: "in_person", signerAppearances: ["in_person", "remote"] })
		).toEqual({ appearanceMode: "remote", forcedRemote: true })
	})

	it("keeps the ENP's choice when every signer is in person", () => {
		expect(
			resolveEnpAppearance({ enpChoice: "in_person", signerAppearances: ["in_person", null] })
		).toEqual({ appearanceMode: "in_person", forcedRemote: false })
		expect(resolveEnpAppearance({ enpChoice: "remote", signerAppearances: ["in_person"] })).toEqual(
			{ appearanceMode: "remote", forcedRemote: false }
		)
	})
})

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

describe("signerUsesVideoMeeting", () => {
	it("keeps remote and hybrid-remote on video", () => {
		expect(signerUsesVideoMeeting("remote")).toBe(true)
		expect(signerUsesVideoMeeting("hybrid", "remote")).toBe(true)
		expect(signerUsesVideoMeeting("hybrid")).toBe(true)
	})

	it("skips LiveKit for pure IEN and hybrid in-person", () => {
		expect(signerUsesVideoMeeting("in_person")).toBe(false)
		expect(signerUsesVideoMeeting("hybrid", "in_person")).toBe(false)
	})
})

describe("signerUsesIenSigningPath", () => {
	it("is true for pure IEN and hybrid in-person only", () => {
		expect(signerUsesIenSigningPath("in_person")).toBe(true)
		expect(signerUsesIenSigningPath("hybrid", "in_person")).toBe(true)
		expect(signerUsesIenSigningPath("hybrid", "remote")).toBe(false)
		expect(signerUsesIenSigningPath("remote")).toBe(false)
	})
})

describe("shouldEnforceIenProximityGate", () => {
	it("skips geofence for remote hybrid appearance", () => {
		expect(shouldEnforceIenProximityGate("hybrid", "remote")).toBe(false)
		expect(shouldEnforceIenProximityGate("in_person", "remote")).toBe(false)
	})

	it("enforces geofence for pure IEN and hybrid in-person", () => {
		expect(shouldEnforceIenProximityGate("in_person")).toBe(true)
		expect(shouldEnforceIenProximityGate("hybrid", "in_person")).toBe(true)
	})
})

describe("appointmentSupportsIenSigning", () => {
	it("covers pure IEN QuickSign and every hybrid notarization", () => {
		expect(appointmentSupportsIenSigning({ kind: "quicksign", sessionMode: "in_person" })).toBe(
			true
		)
		expect(appointmentSupportsIenSigning({ kind: "quicksign", sessionMode: "hybrid" })).toBe(true)
		expect(appointmentSupportsIenSigning({ kind: "standard", sessionMode: "hybrid" })).toBe(true)
	})

	it("leaves REN, standard in-person bookings, and hearings alone", () => {
		expect(appointmentSupportsIenSigning({ kind: "standard", sessionMode: "remote" })).toBe(false)
		expect(appointmentSupportsIenSigning({ kind: "quicksign", sessionMode: "remote" })).toBe(false)
		expect(appointmentSupportsIenSigning({ kind: "standard", sessionMode: "in_person" })).toBe(
			false
		)
		expect(
			appointmentSupportsIenSigning({ kind: "commission_hearing", sessionMode: "hybrid" })
		).toBe(false)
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

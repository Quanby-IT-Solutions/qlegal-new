import { describe, expect, it } from "vitest"

import type { SigningScope } from "@repo/contracts"

import {
	isAccessWithdrawnError,
	revokesOpenCeremony,
	SIGNER_ACCESS_WITHDRAWN_MESSAGE,
	type SignerAccessRevokedEvent,
} from "./signer-access-revoked"

const quicksign: SigningScope = { kind: "quicksign", quicksignProjectId: "project-1" }
const meeting: SigningScope = {
	kind: "meeting",
	appointmentId: "appt-1",
	documentFileObjectId: "file-1",
}

function event(overrides: Partial<SignerAccessRevokedEvent> = {}): SignerAccessRevokedEvent {
	return {
		recipientId: "slot-1",
		quicksignProjectId: "project-1",
		appointmentId: "appt-1",
		accessGeneration: 2,
		...overrides,
	}
}

describe("revokesOpenCeremony", () => {
	it("matches a quicksign tab on its project", () => {
		expect(revokesOpenCeremony(quicksign, event())).toBe(true)
		expect(revokesOpenCeremony(quicksign, event({ quicksignProjectId: "other" }))).toBe(false)
	})

	it("matches a meeting tab on its appointment", () => {
		expect(revokesOpenCeremony(meeting, event())).toBe(true)
		expect(revokesOpenCeremony(meeting, event({ appointmentId: "appt-2" }))).toBe(false)
	})

	it("does not match a meeting tab on a standalone quicksign correction", () => {
		expect(revokesOpenCeremony(meeting, event({ appointmentId: null }))).toBe(false)
	})
})

describe("isAccessWithdrawnError", () => {
	it("treats 401 and 403 as access gone", () => {
		expect(isAccessWithdrawnError({ code: "UNAUTHORIZED" })).toBe(true)
		expect(isAccessWithdrawnError({ code: "FORBIDDEN" })).toBe(true)
		expect(isAccessWithdrawnError({ status: 401 })).toBe(true)
		expect(isAccessWithdrawnError({ status: 403 })).toBe(true)
	})

	it("leaves a closed ceremony, a validation failure and a network blip alone", () => {
		// A 409 means the ceremony closed, not that this signer was replaced: the tab
		// must keep what it has rather than claiming access was withdrawn.
		expect(isAccessWithdrawnError({ code: "CONFLICT", status: 409 })).toBe(false)
		expect(isAccessWithdrawnError({ code: "BAD_REQUEST", status: 400 })).toBe(false)
		expect(isAccessWithdrawnError(new Error("Failed to fetch"))).toBe(false)
		expect(isAccessWithdrawnError(null)).toBe(false)
		expect(isAccessWithdrawnError("forbidden")).toBe(false)
	})
})

describe("the withdrawn message", () => {
	it("names the product exactly and says the account is still signed in", () => {
		expect(SIGNER_ACCESS_WITHDRAWN_MESSAGE).toContain("Notario.PH by Qlegal")
		expect(SIGNER_ACCESS_WITHDRAWN_MESSAGE).toContain("still signed in")
		expect(SIGNER_ACCESS_WITHDRAWN_MESSAGE).not.toContain("token")
	})
})

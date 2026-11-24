import { describe, expect, it } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { needsNotarialCredentialsForQuote } from "./notarial-credentials-gate"

/** Only role + certificate fields matter for this gate. */
function enp(overrides: Partial<UserProfile> = {}): UserProfile {
	return {
		role: "enp",
		rollNumber: "29395",
		rollDate: "2026-10-10",
		commissionNumber: "NPN-2026-00013",
		commissionExpiry: "2027-06-05",
		ptrNumber: "6034312",
		ptrLocation: "Mandaluyong City",
		ptrDate: "2026-09-30",
		ibpNumber: "583375",
		ibpDate: "Dec 18, 2024 (for 2025)",
		ibpChapter: "Albay Chapter",
		mcleStatus: "practicing",
		mclePeriod: "Valid until 12/30/2026",
		mcleNumber: "VIII-0012345",
		mcleDate: "2025-04-14",
		officeAddress: "Notarial Office",
		commissionArea: "Makati City, Metro Manila",
		ulasCompliance: "ULAS-2026-0001",
		ulasNote: "Compliant for 2026",
		ulasDate: "2026-03-18",
		...overrides,
	} as unknown as UserProfile
}

describe("needsNotarialCredentialsForQuote", () => {
	it("does not gate when credentials are complete", () => {
		expect(needsNotarialCredentialsForQuote(enp(), "notarization")).toBe(false)
	})

	it("gates notarization quotes when MCLE is missing", () => {
		expect(
			needsNotarialCredentialsForQuote(enp({ mcleStatus: null, mcleNumber: null }), "notarization")
		).toBe(true)
	})

	it("gates notarization quotes when ULAS compliance is missing", () => {
		expect(needsNotarialCredentialsForQuote(enp({ ulasCompliance: null }), "notarization")).toBe(
			true
		)
	})

	it("skips the gate for consultation quotes even when credentials are incomplete", () => {
		expect(
			needsNotarialCredentialsForQuote(enp({ ulasCompliance: null }), "consultation")
		).toBe(false)
	})

	it("skips the gate for non-ENP profiles", () => {
		expect(
			needsNotarialCredentialsForQuote(enp({ role: "client", ulasCompliance: null }), "notarization")
		).toBe(false)
	})

	it("skips the gate when profile is undefined", () => {
		expect(needsNotarialCredentialsForQuote(undefined, "notarization")).toBe(false)
	})
})

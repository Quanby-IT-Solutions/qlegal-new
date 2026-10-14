import { describe, expect, it } from "vitest"

import type { UserProfile } from "@repo/contracts"

import {
	isNotarialCredentialsComplete,
	listNotarialCredentialFields,
	missingNotarialCredentialFields,
} from "./notarial-credentials-complete"

/** Only the credential fields matter here; the rest of a profile is irrelevant to this check. */
function enp(overrides: Partial<UserProfile> = {}): UserProfile {
	return {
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

describe("the ENP's MCLE and ULAS compliance details", () => {
	/**
	 * The commission says where an ENP may notarize, and the certificate prints it. It was
	 * stored — onboarding writes it to the ENP's city/province — and the profile had no way
	 * to see or correct it, so a wrong value could only be fixed by an admin.
	 */
	it("counts the commission area among the credentials a profile needs", () => {
		const labels = listNotarialCredentialFields(enp()).map(field => field.label)

		expect(labels).toContain("Commission area")
		expect(labels).toContain("MCLE compliance note")
		expect(labels).toContain("MCLE compliance no.")
		expect(labels).toContain("Date of MCLE Compliance")
		expect(labels).toContain("ULAS compliance")
	})

	it("is incomplete until the commission area is filled in", () => {
		expect(isNotarialCredentialsComplete(enp())).toBe(true)

		const missing = missingNotarialCredentialFields(enp({ commissionArea: null }))
		expect(missing.map(field => field.label)).toEqual(["Commission area"])
	})

	/**
	 * ULAS is the other half of what an ENA checks: the number goes on the seal, and the note
	 * and date are what a commission is verified against. The number stays the one that must
	 * be filled in — an ENP who has not been given a date yet should not be told their
	 * credentials are incomplete.
	 */
	it("keeps the ULAS note and date optional beside the required number", () => {
		expect(isNotarialCredentialsComplete(enp({ ulasNote: null, ulasDate: null }))).toBe(true)

		const missing = missingNotarialCredentialFields(enp({ ulasCompliance: null }))
		expect(missing.map(field => field.label)).toEqual(["ULAS compliance"])
	})

	it("asks a newly admitted ENP for the admission date instead of an MCLE number", () => {
		const labels = listNotarialCredentialFields(
			enp({ mcleStatus: "newly_admitted", mcleNumber: null })
		).map(field => field.label)

		expect(labels).toContain("Date of admission")
		expect(labels).not.toContain("MCLE compliance no.")
	})
})

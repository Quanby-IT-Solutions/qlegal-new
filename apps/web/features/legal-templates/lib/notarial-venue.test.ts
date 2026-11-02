import { describe, expect, it } from "vitest"

import {
	asNotarizationType,
	ENF_NAME,
	executionVenue,
	notarialVenue,
	withCountry,
} from "@/features/legal-templates/lib/notarial-venue"

describe("notarialVenue", () => {
	it("names the Electronic Notarial Facility for remote notarization", () => {
		expect(notarialVenue("ren", "Legazpi City")).toBe(
			`${ENF_NAME}, an accredited Electronic Notarial Facility`
		)
	})

	it("names the stated place for in-person electronic notarization", () => {
		expect(notarialVenue("ien", "Legazpi City")).toBe(
			`Legazpi City, Philippines, through ${ENF_NAME}, an Electronic Notarial Facility`
		)
	})
})

describe("executionVenue", () => {
	it("says where the deed is made and executed", () => {
		expect(executionVenue("ren", "Legazpi City")).toBe(
			`at ${ENF_NAME}, an accredited Electronic Notarial Facility`
		)
		expect(executionVenue("ien", "Legazpi City")).toBe("in Legazpi City, Philippines")
	})
})

describe("withCountry", () => {
	it("adds the country once", () => {
		expect(withCountry("Legazpi City")).toBe("Legazpi City, Philippines")
		expect(withCountry("Mandaue City, Cebu, Philippines")).toBe("Mandaue City, Cebu, Philippines")
		expect(withCountry("Mandaue City, Philippines.")).toBe("Mandaue City, Philippines")
	})

	it("leaves a blank to fill when no place is given", () => {
		expect(withCountry("  ")).toBe("_____________, Philippines")
	})
})

describe("asNotarizationType", () => {
	it("defaults anything unrecognised to remote notarization", () => {
		expect(asNotarizationType("ien")).toBe("ien")
		expect(asNotarizationType("ren")).toBe("ren")
		expect(asNotarizationType(undefined)).toBe("ren")
		expect(asNotarizationType("other")).toBe("ren")
	})
})

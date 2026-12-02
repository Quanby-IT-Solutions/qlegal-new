import { describe, expect, it } from "vitest"

import {
	notarialBookLocationLabel,
	notarialBookLocationLines,
	resolveNotarialBookPlace,
} from "./notarial-book-location"

const PH = "All parties are within the Philippines"

describe("resolveNotarialBookPlace (QUA-622)", () => {
	it("prefers the lobby geolocation over the appointment location", () => {
		expect(
			resolveNotarialBookPlace({
				notarizationLocation: " Cebu City ",
				appointmentLocation: "Makati City",
			})
		).toBe("Cebu City")
	})

	it("uses the appointment location when there is no lobby geolocation", () => {
		for (const empty of [undefined, null, "", "  "]) {
			expect(
				resolveNotarialBookPlace({
					notarizationLocation: empty,
					appointmentLocation: " Makati City ",
				})
			).toBe("Makati City")
		}
	})

	it("uses a caller-held location only when it is a place", () => {
		expect(resolveNotarialBookPlace({ listedLocation: "Pasig City" })).toBe("Pasig City")
		for (const notAPlace of ["—", "-", "Book 1, Page 2", PH, " "]) {
			expect(resolveNotarialBookPlace({ listedLocation: notAPlace })).toBeNull()
		}
	})

	it("falls back to the client's per-signer places, de-duplicated", () => {
		expect(
			resolveNotarialBookPlace({ partySigningLocations: ["Taguig", " Taguig ", "", "Davao"] })
		).toBe("Taguig; Davao")
	})

	it("is null when nothing was recorded", () => {
		expect(resolveNotarialBookPlace({})).toBeNull()
		expect(resolveNotarialBookPlace({ partySigningLocations: [] })).toBeNull()
	})
})

describe("notarialBookLocationLabel / notarialBookLocationLines", () => {
	it("label is the place, or the Philippines statement", () => {
		expect(notarialBookLocationLabel({ appointmentLocation: "Makati City" })).toBe("Makati City")
		expect(notarialBookLocationLabel({})).toBe(PH)
	})

	it("lines are the statement and the place, or the statement alone", () => {
		expect(notarialBookLocationLines({ appointmentLocation: "Makati City" })).toEqual([
			PH,
			"Makati City",
		])
		expect(notarialBookLocationLines({ appointmentLocation: "  " })).toEqual([PH])
	})

	it("says the party is abroad for an embassy or consulate", () => {
		expect(notarialBookLocationLines({ appointmentLocation: "Philippine Embassy, Tokyo" })).toEqual(
			["Party is abroad (Philippine Embassy, Tokyo)"]
		)
	})
})

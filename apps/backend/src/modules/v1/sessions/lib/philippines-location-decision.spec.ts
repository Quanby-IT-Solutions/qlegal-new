import { readFileSync } from "node:fs"
import { join } from "node:path"

import { decidePhilippinesLocation } from "./philippines-location-decision"

const base = { role: "client" as const, latitude: 14.6, longitude: 121, requiredCountry: "PH" }

describe("decidePhilippinesLocation (the isolated inside/outside decision, T-003 seam)", () => {
	it("allows a position whose country is the required country", () => {
		expect(decidePhilippinesLocation({ ...base, countryCode: "PH" })).toEqual({
			allowed: true,
			reason: "in_philippines",
			details: { isInPhilippines: true },
		})
	})

	it("compares case-insensitively on both sides", () => {
		expect(decidePhilippinesLocation({ ...base, countryCode: "ph" }).allowed).toBe(true)
		expect(
			decidePhilippinesLocation({ ...base, countryCode: "PH", requiredCountry: "ph" }).allowed
		).toBe(true)
	})

	it("rejects any other country as outside_philippines", () => {
		expect(decidePhilippinesLocation({ ...base, countryCode: "US" })).toEqual({
			allowed: false,
			reason: "outside_philippines",
			details: { isInPhilippines: false },
		})
	})

	it.each(["client", "enp", "admin", "sub_org_admin", "guest_signer"] as const)(
		"gives the same verdict for role %s",
		role => {
			expect(decidePhilippinesLocation({ ...base, role, countryCode: "PH" }).allowed).toBe(true)
			expect(decidePhilippinesLocation({ ...base, role, countryCode: "JP" }).allowed).toBe(false)
		}
	)

	it("does not let accuracy change today's verdict", () => {
		expect(
			decidePhilippinesLocation({ ...base, countryCode: "PH", accuracyMeters: 99_999 }).allowed
		).toBe(true)
	})
})

describe("decision wiring", () => {
	const service = readFileSync(join(__dirname, "..", "location-verification.service.ts"), "utf8")

	it("lobby and upload verification both reach the decision through the one shared pipeline", () => {
		expect(service.match(/decidePhilippinesLocation\(/g)).toHaveLength(1)
		expect(service).toContain("runVerification(")
		expect(service).not.toContain("verifyLocationForRole(")
		expect(service).not.toMatch(/countryCode\.toUpperCase\(\) === requireCountry/)
	})
})

import { describe, expect, it } from "vitest"

import { parseGaMeasurementId } from "./ga-measurement-id"

describe("parseGaMeasurementId", () => {
	it("accepts a GA4 measurement ID", () => {
		expect(parseGaMeasurementId("G-R41ZVFL9HC")).toBe("G-R41ZVFL9HC")
	})

	it("trims surrounding whitespace", () => {
		expect(parseGaMeasurementId("  G-R41ZVFL9HC  ")).toBe("G-R41ZVFL9HC")
	})

	it("rejects empty, Universal Analytics, and garbage values", () => {
		expect(parseGaMeasurementId(undefined)).toBeUndefined()
		expect(parseGaMeasurementId(null)).toBeUndefined()
		expect(parseGaMeasurementId("")).toBeUndefined()
		expect(parseGaMeasurementId("   ")).toBeUndefined()
		expect(parseGaMeasurementId("UA-123456-1")).toBeUndefined()
		expect(parseGaMeasurementId("gtm-abc")).toBeUndefined()
		expect(parseGaMeasurementId("G-")).toBeUndefined()
		expect(parseGaMeasurementId("G-r41zvfl9hc")).toBeUndefined()
	})
})

import { describe, expect, it } from "vitest"

import { scStatusLabel, scStatusTone } from "./sc-status-pill"

describe("SC status pill", () => {
	it("marks active as ready", () => {
		expect(scStatusTone("active")).toBe("ready")
		expect(scStatusLabel("active")).toBe("Active")
	})

	it.each(["inactive", "cancelled", "revoked", "suspended", "disqualified", "expired"])(
		"marks %s as blocked",
		word => {
			expect(scStatusTone(word)).toBe("blocked")
		}
	)

	it("shows any other word as-is, neutral (Ken answer 3)", () => {
		expect(scStatusTone("under review")).toBe("neutral")
		expect(scStatusLabel("under review")).toBe("under review")
	})
})

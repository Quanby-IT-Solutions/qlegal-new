import { describe, expect, it } from "vitest"

import { consultationQreditCountLabel } from "./enp-session-qredit-estimate"

describe("consultationQreditCountLabel", () => {
	it("uses the PH rate when location is unknown or in-country", () => {
		expect(consultationQreditCountLabel(false, 30, null)).toContain("1 Qredit / 30 min")
		expect(consultationQreditCountLabel(false, 30, true)).toContain("1 Qredit / 30 min")
	})

	it("uses the overseas rate for OFW / outside-PH consultations", () => {
		const label = consultationQreditCountLabel(false, 30, false)
		expect(label).toContain("5 Qredits / 30 min")
		expect(label).not.toContain("1 Qredit / 30 min")
		expect(label).toContain("Locked when you sent the quote.")
	})
})

describe("lobby overseas caption inference", () => {
	it("treats a × 5 Qredit breakdown line as overseas", () => {
		const breakdown = [{ label: "1 × 30 min × 5 Qredits", tokens: 2.5 }]
		const overseas = breakdown.some(row => row.label.includes("× 5 Qredit"))
		expect(overseas).toBe(true)
		expect(consultationQreditCountLabel(false, 30, overseas ? false : null)).not.toContain(
			"1 Qredit / 30 min"
		)
	})
})

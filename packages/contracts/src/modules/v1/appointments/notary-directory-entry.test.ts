import { describe, expect, it } from "vitest"

import { NotaryDirectoryEntrySchema } from "./appointments.schema"

const SENTINEL_EMAIL = "sentinel.leak.check@example.invalid"

const entry = {
	id: "enp-1",
	firstName: "Ana",
	lastName: "Santos",
	city: "Makati",
	province: "Metro Manila",
	specializations: [],
	legalSpecializations: [],
	bionote: null,
	paymentCancellationPolicy: null,
	baseFee: 250,
	availableModes: ["remote"],
	rating: 0,
	reviewCount: 0,
	isOnline: false,
	avatarUrl: null,
	kind: "enp",
}

describe("NotaryDirectoryEntrySchema (public directory)", () => {
	it("has no email field", () => {
		expect(Object.keys(NotaryDirectoryEntrySchema.shape)).not.toContain("email")
	})

	it("drops an email that slips into the payload", () => {
		const parsed = NotaryDirectoryEntrySchema.parse({ ...entry, email: SENTINEL_EMAIL })
		expect(parsed).not.toHaveProperty("email")
		expect(JSON.stringify(parsed)).not.toContain(SENTINEL_EMAIL)
	})
})

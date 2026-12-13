import { kycRetentionUntil } from "./kyc-audit-retention"

describe("kycRetentionUntil", () => {
	const decidedAt = new Date("2026-12-13T00:00:00.000Z")

	it("stores no deadline when the DPO has not set a period", () => {
		expect(kycRetentionUntil(decidedAt, undefined)).toBeNull()
		expect(kycRetentionUntil(decidedAt, null)).toBeNull()
		expect(kycRetentionUntil(decidedAt, 0)).toBeNull()
	})

	it("stamps a deadline that many days later without deleting anything", () => {
		expect(kycRetentionUntil(decidedAt, 365)?.toISOString()).toBe("2027-12-13T00:00:00.000Z")
	})
})

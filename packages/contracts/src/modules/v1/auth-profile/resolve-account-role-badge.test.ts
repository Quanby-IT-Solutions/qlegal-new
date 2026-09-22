import { describe, expect, it } from "vitest"

import { resolveAccountRoleBadge } from "./resolve-account-role-badge.js"

describe("resolveAccountRoleBadge", () => {
	it("labels plain clients as Client", () => {
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: false,
			})
		).toBe("client")
	})

	it("labels ENP applicants missing roll or NPN as Lawyer", () => {
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: true,
				rollNumber: null,
				npnCommissionNo: null,
			})
		).toBe("lawyer")
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: true,
				rollNumber: "12345",
				npnCommissionNo: null,
			})
		).toBe("lawyer")
	})

	it("labels applicants with credentials but expired/blocked commission as Lawyer", () => {
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: true,
				rollNumber: "12345",
				npnCommissionNo: "NPN-001",
				commissionValidUntil: "2020-01-01",
				now: new Date("2026-09-22T00:00:00.000Z"),
			})
		).toBe("lawyer")
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: true,
				rollNumber: "12345",
				npnCommissionNo: "NPN-001",
				scCommissionStatus: "inactive",
				commissionValidUntil: "2027-01-01",
			})
		).toBe("lawyer")
	})

	it("labels applicants with roll, NPN, and valid commission as ENP", () => {
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: true,
				rollNumber: "12345",
				npnCommissionNo: "NPN-001",
				scCommissionStatus: "active",
				commissionValidUntil: "2027-01-01",
				now: new Date("2026-09-22T00:00:00.000Z"),
			})
		).toBe("enp")
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: true,
				rollNumber: "12345",
				npnCommissionNo: "NPN-001",
				commissionValidUntil: "2027-01-01",
				now: new Date("2026-09-22T00:00:00.000Z"),
			})
		).toBe("enp")
	})
})

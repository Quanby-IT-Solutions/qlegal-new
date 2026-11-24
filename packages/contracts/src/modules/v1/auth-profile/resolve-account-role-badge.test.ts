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

	it("keeps ENP applicants as Client until lawyer verification is approved", () => {
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: true,
				rollNumber: null,
				npnCommissionNo: null,
				lawyerVerificationStatus: "none",
			})
		).toBe("client")
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: true,
				rollNumber: "12345",
				npnCommissionNo: null,
				lawyerVerificationStatus: "pending",
			})
		).toBe("client")
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: true,
				rollNumber: null,
				npnCommissionNo: null,
				lawyerVerificationStatus: "approved",
			})
		).toBe("lawyer")
	})

	it("labels course graduates missing roll or NPN as Lawyer", () => {
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: true,
				courseCompletedAt: "2026-01-01",
				commissionCertificateStatus: "approved",
				rollNumber: null,
				npnCommissionNo: null,
			})
		).toBe("lawyer")
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: true,
				courseCompletedAt: "2026-01-01",
				commissionCertificateStatus: "approved",
				rollNumber: "12345",
				npnCommissionNo: null,
			})
		).toBe("lawyer")
	})

	it("keeps applicants without a completed course as Clients", () => {
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: true,
				commissionCertificateStatus: "none",
			})
		).toBe("client")
	})

	it("labels course graduates without certificate approval as Lawyers", () => {
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: true,
				courseCompletedAt: "2026-01-01",
				commissionCertificateStatus: "pending",
			})
		).toBe("lawyer")
	})

	it("labels applicants with credentials but expired/blocked commission as Lawyer", () => {
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: true,
				courseCompletedAt: "2026-01-01",
				commissionCertificateStatus: "approved",
				rollNumber: "12345",
				npnCommissionNo: "NPN-001",
				commissionValidUntil: "2020-01-01",
				now: new Date("2026-09-22T00:00:00.000Z"),
			})
		).toBe("lawyer")
		expect(
			resolveAccountRoleBadge({
				hasEnpProfile: true,
				courseCompletedAt: "2026-01-01",
				commissionCertificateStatus: "approved",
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
				courseCompletedAt: "2026-01-01",
				commissionCertificateStatus: "approved",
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
				courseCompletedAt: "2026-01-01",
				commissionCertificateStatus: "approved",
				rollNumber: "12345",
				npnCommissionNo: "NPN-001",
				commissionValidUntil: "2027-01-01",
				now: new Date("2026-09-22T00:00:00.000Z"),
			})
		).toBe("enp")
	})
})

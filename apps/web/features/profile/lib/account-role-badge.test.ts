import { describe, expect, it } from "vitest"

import {
	accountRoleBadgeLabel,
	isLawyerAccount,
	resolveProfileAccountRoleBadge,
} from "./account-role-badge"

describe("accountRoleBadgeLabel", () => {
	it("maps badges to short labels", () => {
		expect(accountRoleBadgeLabel("client")).toBe("Client")
		expect(accountRoleBadgeLabel("lawyer")).toBe("Lawyer")
		expect(accountRoleBadgeLabel("enp")).toBe("ENP")
	})
})

describe("resolveProfileAccountRoleBadge", () => {
	it("prefers API accountRoleBadge", () => {
		expect(
			resolveProfileAccountRoleBadge({
				accountRoleBadge: "lawyer",
				hasEnpProfile: true,
				rollNumber: "1",
				commissionNumber: "NPN-1",
			})
		).toBe("lawyer")
	})

	it("falls back using credentials and commission block", () => {
		expect(resolveProfileAccountRoleBadge({ hasEnpProfile: false })).toBe("client")
		expect(
			resolveProfileAccountRoleBadge({
				hasEnpProfile: true,
				rollNumber: null,
				commissionNumber: null,
			})
		).toBe("client")
		expect(
			resolveProfileAccountRoleBadge({
				hasEnpProfile: true,
				rollNumber: null,
				commissionNumber: null,
				courseCompletedAt: "2026-01-01T00:00:00.000Z",
				commissionCertificateStatus: "pending",
			})
		).toBe("lawyer")
		expect(
			resolveProfileAccountRoleBadge({
				hasEnpProfile: true,
				lawyerVerificationStatus: "approved",
			})
		).toBe("lawyer")
		expect(
			resolveProfileAccountRoleBadge({
				hasEnpProfile: true,
				rollNumber: "12345",
				commissionNumber: "NPN-001",
				courseCompletedAt: "2026-01-01T00:00:00.000Z",
				commissionCertificateStatus: "approved",
				commissionValidation: { blocked: true },
			})
		).toBe("lawyer")
		expect(
			resolveProfileAccountRoleBadge({
				hasEnpProfile: true,
				rollNumber: "12345",
				commissionNumber: "NPN-001",
				courseCompletedAt: "2026-01-01T00:00:00.000Z",
				commissionCertificateStatus: "approved",
			})
		).toBe("enp")
	})
})

describe("isLawyerAccount", () => {
	it("detects lawyer badge accounts", () => {
		expect(isLawyerAccount({ accountRoleBadge: "lawyer" })).toBe(true)
		expect(isLawyerAccount({ accountRoleBadge: "enp" })).toBe(false)
	})
})

describe("resolveProfileAccountRoleBadge with a revoked certificate (T-007)", () => {
	it("reads Lawyer, never ENP, even with complete credentials", () => {
		expect(
			resolveProfileAccountRoleBadge({
				hasEnpProfile: true,
				courseCompletedAt: "2026-01-01T00:00:00.000Z",
				commissionCertificateStatus: "revoked",
				rollNumber: "12345",
				commissionNumber: "NPN-2025-012345",
			})
		).toBe("lawyer")
	})
})

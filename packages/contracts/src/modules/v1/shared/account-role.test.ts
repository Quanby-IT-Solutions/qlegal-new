import { describe, expect, it } from "vitest"

import {
	endOfManilaDay,
	evaluateNotarizationEligibility,
	isConsultationOnly,
	resolveAccountRole,
} from "./account-role.js"

const approved = {
	hasEnpProfile: true,
	commissionCertificateStatus: "approved" as const,
	courseCompletedAt: "2026-01-01",
	rollNumber: "12345",
	npnCommissionNo: "NPN-1",
	commissionValidUntil: "2027-12-31",
	scCommissionStatus: "active",
}

describe("account role vs notarization (T-008 §3.7)", () => {
	it("labels ENP by the approved certificate only", () => {
		expect(resolveAccountRole(approved)).toBe("enp")
		expect(resolveAccountRole({ ...approved, npnCommissionNo: null })).toBe("enp")
		expect(resolveAccountRole({ ...approved, courseCompletedAt: null })).toBe("enp")
		expect(resolveAccountRole({ ...approved, commissionCertificateStatus: "revoked" })).toBe(
			"lawyer"
		)
		expect(
			resolveAccountRole({
				...approved,
				commissionCertificateStatus: "pending",
				courseCompletedAt: null,
				lawyerVerificationStatus: "approved",
			})
		).toBe("lawyer")
		expect(
			resolveAccountRole({
				...approved,
				commissionCertificateStatus: "none",
				courseCompletedAt: null,
			})
		).toBe("client")
		expect(resolveAccountRole({ ...approved, hasEnpProfile: false })).toBe("client")
	})

	it("pauses notarization with a reason, separately from the label", () => {
		const now = new Date("2026-11-17T04:00:00Z")
		expect(evaluateNotarizationEligibility(approved, now)).toEqual({
			available: true,
			reason: null,
		})
		expect(evaluateNotarizationEligibility({ ...approved, rollNumber: " " }, now).reason).toBe(
			"missing_roll"
		)
		expect(
			evaluateNotarizationEligibility({ ...approved, npnCommissionNo: null }, now).reason
		).toBe("missing_npn")
		expect(
			evaluateNotarizationEligibility({ ...approved, scCommissionStatus: " Suspended " }, now)
				.reason
		).toBe("sc_blocked")
		expect(
			evaluateNotarizationEligibility({ ...approved, commissionValidUntil: null }, now).reason
		).toBe("commission_expired")
		expect(
			evaluateNotarizationEligibility({ ...approved, commissionCertificateStatus: "revoked" }, now)
				.reason
		).toBe("not_enp")
	})

	it("expires at the end of the Manila day", () => {
		const end = endOfManilaDay("2026-11-17")!
		expect(end.toISOString()).toBe("2026-11-17T15:59:59.999Z")
		const lastMoment = new Date("2026-11-17T15:59:59.000Z")
		const nextDay = new Date("2026-11-17T16:00:00.000Z")
		const s = { ...approved, commissionValidUntil: "2026-11-17" }
		expect(evaluateNotarizationEligibility(s, lastMoment).available).toBe(true)
		expect(evaluateNotarizationEligibility(s, nextDay).reason).toBe("commission_expired")
	})

	it("is consultation-only for an ENP profile that can't notarize", () => {
		expect(isConsultationOnly({ hasEnpProfile: true, notarization: { available: false } })).toBe(
			true
		)
		expect(isConsultationOnly({ hasEnpProfile: true, notarization: { available: true } })).toBe(
			false
		)
		expect(isConsultationOnly({ hasEnpProfile: false, notarization: null })).toBe(false)
	})
})

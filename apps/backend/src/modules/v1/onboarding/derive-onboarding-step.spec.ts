import type { clientProfiles, enpProfiles } from "@repo/db/schema"

import { deriveOnboardingStep, isEnpOnboardingComplete } from "./derive-onboarding-step"

type EnpRow = typeof enpProfiles.$inferSelect

function enp(overrides?: Partial<EnpRow>): EnpRow {
	return {
		userId: "enp-1",
		firstName: "",
		lastName: "",
		phoneE164: null,
		courseCompletedAt: null,
		certificateStatus: "none",
		commissionCertificateStatus: "none",
		npnCommissionNo: null,
		...overrides,
	} as EnpRow
}

describe("deriveOnboardingStep", () => {
	it("leaves an unapproved applicant on practice details", () => {
		expect(deriveOnboardingStep(enp(), undefined)).toBe("professional_profile")
	})

	it("opens the dashboard after superadmin approves the commission certificate", () => {
		expect(
			deriveOnboardingStep(
				enp({ commissionCertificateStatus: "approved", courseCompletedAt: null }),
				{ userId: "enp-1" } as typeof clientProfiles.$inferSelect
			)
		).toBe("complete")
	})

	it("skips QLearn and Commission steps while a commissioned certificate is pending", () => {
		expect(deriveOnboardingStep(enp({ commissionCertificateStatus: "pending" }), undefined)).toBe(
			"review"
		)
	})

	it("returns a rejected commissioned applicant to the start of setup", () => {
		expect(deriveOnboardingStep(enp({ commissionCertificateStatus: "rejected" }), undefined)).toBe(
			"professional_profile"
		)
	})

	it("does not treat course-certified profiles as ENP without an approved commission", () => {
		const row = enp({ certificateStatus: "certified", commissionCertificateStatus: "none" })
		expect(isEnpOnboardingComplete(row)).toBe(false)
		expect(deriveOnboardingStep(row, undefined)).not.toBe("complete")
	})

	it("treats an approved commission certificate as ENP", () => {
		expect(isEnpOnboardingComplete(enp({ commissionCertificateStatus: "approved" }))).toBe(true)
	})
})

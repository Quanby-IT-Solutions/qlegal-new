import type { clientProfiles, enpProfiles } from "@repo/db/schema"

import { deriveOnboardingStep } from "./derive-onboarding-step"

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

	it("treats legacy certified ENPs as complete without the new upload status", () => {
		expect(
			deriveOnboardingStep(
				enp({ certificateStatus: "certified", commissionCertificateStatus: "none" }),
				undefined
			)
		).toBe("complete")
	})
})

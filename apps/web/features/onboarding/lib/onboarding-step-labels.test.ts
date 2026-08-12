import { describe, expect, it } from "vitest"

import { onboardingCurrentSupportingCopy } from "@/features/onboarding/lib/onboarding-step-labels"

describe("onboardingCurrentSupportingCopy", () => {
	it("uses the QLearn ENP certification course name for the LMS course step", () => {
		const copy = onboardingCurrentSupportingCopy("certification_course", "enp", {
			lmsIntegration: true,
		})

		expect(copy).toContain("Quanby Legal Enp Certification")
		expect(copy).not.toContain("Mastering Quanby Legal")
	})
})

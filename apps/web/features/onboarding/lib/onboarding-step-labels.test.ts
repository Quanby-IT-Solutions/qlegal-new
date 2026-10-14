import { describe, expect, it } from "vitest"

import { brand } from "@/core/brand/brand"
import { onboardingCurrentSupportingCopy } from "@/features/onboarding/lib/onboarding-step-labels"

describe("onboardingCurrentSupportingCopy", () => {
	it("uses the QLearn ENP certification course name for the LMS course step", () => {
		const copy = onboardingCurrentSupportingCopy("certification_course", "enp", {
			lmsIntegration: true,
		})

		// The course is named after the brand the ENP applied through, not the company (`SET-3`).
		expect(copy).toContain(`${brand.shortName} Enp Certification`)
		expect(copy).not.toContain(`Mastering ${brand.shortName}`)
	})
})

import { describe, expect, it } from "vitest"

import { BOUNDED_JSON_RECORD_MAX_KEYS } from "../shared/schemas.js"
import { SubmitOnboardingStepSchema } from "./onboarding.schema.js"

describe("SubmitOnboardingStepSchema", () => {
	it("accepts sampled onboarding JSON data", () => {
		const result = SubmitOnboardingStepSchema.safeParse({
			step: "professional_profile",
			data: {
				rollNumber: "ENP-12345",
				yearsActive: 4,
				remoteNotarization: true,
				address: {
					city: "Makati",
				},
			},
		})

		expect(result.success).toBe(true)
	})

	it("rejects onboarding data over the key-count cap", () => {
		const result = SubmitOnboardingStepSchema.safeParse({
			step: "professional_profile",
			data: Object.fromEntries(
				Array.from({ length: BOUNDED_JSON_RECORD_MAX_KEYS + 1 }, (_, index) => [
					`field_${index}`,
					"value",
				])
			),
		})

		expect(result.success).toBe(false)
	})
})

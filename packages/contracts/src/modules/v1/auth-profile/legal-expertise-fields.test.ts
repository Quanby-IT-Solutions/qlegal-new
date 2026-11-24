import { describe, expect, it } from "vitest"

import { UpdateProfileSchema, UserProfileSchema } from "./auth-profile.schema.js"
import {
	isRetiredLegalExpertiseField,
	LEGAL_EXPERTISE_FIELDS,
	LEGAL_EXPERTISE_OTHER_LABELS,
} from "./legal-expertise-fields.js"

describe("retired consultation areas of practice", () => {
	it("hides the placeholder and the retired education field, including case and surrounding space", () => {
		for (const field of ["test", " Test ", "TEST", "Area of education", "  area of education  "]) {
			expect(isRetiredLegalExpertiseField(field)).toBe(true)
		}
	})

	it("keeps the presets, genuine custom areas, and both Other labels", () => {
		for (const field of [
			...LEGAL_EXPERTISE_FIELDS,
			...Object.values(LEGAL_EXPERTISE_OTHER_LABELS),
			"Maritime Law",
			"testing",
			"Testamentary Law",
		]) {
			expect(isRetiredLegalExpertiseField(field)).toBe(false)
		}
	})

	it("still lets a lawyer profile save and display the placeholder", () => {
		const saved = UpdateProfileSchema.safeParse({
			legalSpecializations: ["test", "  Maritime Law  "],
		})

		expect(saved.success).toBe(true)
		if (saved.success) {
			expect(saved.data.legalSpecializations).toEqual(["test", "Maritime Law"])
		}
		expect(UserProfileSchema.shape.legalSpecializations.safeParse(["test"]).success).toBe(true)
	})
})

import { describe, expect, it } from "vitest"

import { UpdateProfileSchema } from "./auth-profile.schema.js"

describe("UpdateProfileSchema notarialAcknowledgmentText", () => {
	it("accepts omitted, empty, and trimmed-length custom text", () => {
		expect(UpdateProfileSchema.parse({}).notarialAcknowledgmentText).toBeUndefined()
		expect(
			UpdateProfileSchema.parse({ notarialAcknowledgmentText: "   " }).notarialAcknowledgmentText
		).toBe("   ")
		expect(
			UpdateProfileSchema.parse({ notarialAcknowledgmentText: "Custom statement." })
				.notarialAcknowledgmentText
		).toBe("Custom statement.")
	})

	it("rejects text longer than 8000 characters", () => {
		const result = UpdateProfileSchema.safeParse({
			notarialAcknowledgmentText: "a".repeat(8001),
		})
		expect(result.success).toBe(false)
	})
})

import { describe, expect, it } from "vitest"

import { DirectorySearchSchema } from "./appointments.schema.js"

describe("DirectorySearchSchema", () => {
	it("accepts an appointment city up to 120 characters", () => {
		const result = DirectorySearchSchema.safeParse({
			city: "x".repeat(120),
		})

		expect(result.success).toBe(true)
	})

	it("rejects an appointment city over 120 characters", () => {
		const result = DirectorySearchSchema.safeParse({
			city: "x".repeat(121),
		})

		expect(result.success).toBe(false)
	})
})

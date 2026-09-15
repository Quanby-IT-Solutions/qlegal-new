import { describe, expect, it } from "vitest"

import { CreateSubOrgSchema } from "./sub-orgs.schema.js"

describe("CreateSubOrgSchema", () => {
	it("accepts a sub-org description up to 2000 characters", () => {
		const result = CreateSubOrgSchema.safeParse({
			name: "Ada Legal",
			description: "x".repeat(2000),
		})

		expect(result.success).toBe(true)
	})

	it("rejects a sub-org description over 2000 characters", () => {
		const result = CreateSubOrgSchema.safeParse({
			name: "Ada Legal",
			description: "x".repeat(2001),
		})

		expect(result.success).toBe(false)
	})
})

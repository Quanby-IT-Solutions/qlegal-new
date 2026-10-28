import { describe, expect, it } from "vitest"

import { UpdateProfileSchema, UserProfileSchema } from "./auth-profile.schema.js"

const readPolicy = UserProfileSchema.shape.paymentCancellationPolicy

describe("ENP payment cancellation policy", () => {
	it("accepts a policy of 2000 characters on update and on read", () => {
		const policy = "a".repeat(2000)
		const updated = UpdateProfileSchema.safeParse({ paymentCancellationPolicy: policy })
		expect(updated.success).toBe(true)
		if (updated.success) {
			expect(readPolicy.safeParse(updated.data.paymentCancellationPolicy).success).toBe(true)
		}
	})

	it("rejects a policy longer than 2000 characters", () => {
		expect(
			UpdateProfileSchema.safeParse({ paymentCancellationPolicy: "a".repeat(2001) }).success
		).toBe(false)
	})

	it("allows a blank or null policy on read", () => {
		expect(readPolicy.safeParse(null).success).toBe(true)
		expect(readPolicy.safeParse(undefined).success).toBe(true)
		expect(UpdateProfileSchema.safeParse({ paymentCancellationPolicy: "   " }).success).toBe(true)
		expect(UpdateProfileSchema.safeParse({}).success).toBe(true)
	})
})

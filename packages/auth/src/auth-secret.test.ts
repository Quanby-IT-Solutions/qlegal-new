import { describe, expect, it } from "vitest"

import { BETTER_AUTH_SECRET_MIN_LENGTH, isWeakBetterAuthSecret } from "./auth-secret.js"

describe("isWeakBetterAuthSecret (CFG-1)", () => {
	it("rejects values shorter than the minimum length", () => {
		expect(isWeakBetterAuthSecret("a".repeat(BETTER_AUTH_SECRET_MIN_LENGTH - 1))).toBe(true)
	})

	it("accepts a random value at exactly the minimum length", () => {
		expect(isWeakBetterAuthSecret("qX7#vL2mN9pR4tY6wZ1cE8bH3jK5sA0d")).toBe(false)
	})

	it("rejects the shipped .env.example default", () => {
		expect(isWeakBetterAuthSecret("default-secret-for-testing-change-in-production")).toBe(true)
	})

	it("rejects other common placeholder phrasing regardless of length", () => {
		const placeholders = [
			"your-super-secret-key-goes-here-please-change",
			"example-better-auth-secret-value-1234567890",
			"REPLACE_ME_WITH_A_REAL_SECRET_VALUE_1234567890",
			"TODO-generate-a-real-secret-before-deploying",
			"this-is-an-insecure-secret-do-not-use-in-prod",
		]
		for (const value of placeholders) {
			expect(isWeakBetterAuthSecret(value)).toBe(true)
		}
	})

	it("accepts a long base64-style generated secret", () => {
		expect(
			isWeakBetterAuthSecret("kM3n9QvB7xL2wR8sT1yU4pF6oC5dE0gH+jK9mN2vB7xL2wR8sT1yU4pF6oC5dE0g==")
		).toBe(false)
	})
})

import { describe, expect, it } from "vitest"

import {
	getPasswordPolicyError,
	getUnmetPasswordRequirements,
	PasswordPolicySchema,
} from "./password-policy.js"

describe("password policy", () => {
	it("accepts a password meeting every rule", () => {
		expect(getPasswordPolicyError("Abc12!")).toBeNull()
		expect(PasswordPolicySchema.safeParse("Abc12!").success).toBe(true)
	})

	it("reports each missing rule", () => {
		expect(getUnmetPasswordRequirements("").map(r => r.id)).toEqual([
			"length",
			"number",
			"symbol",
			"uppercase",
			"lowercase",
		])
		expect(getUnmetPasswordRequirements("abcdef1!").map(r => r.id)).toEqual(["uppercase"])
		expect(getUnmetPasswordRequirements("ABCDEF1!").map(r => r.id)).toEqual(["lowercase"])
		expect(getUnmetPasswordRequirements("Abcdef!").map(r => r.id)).toEqual(["number"])
		expect(getUnmetPasswordRequirements("Abcdef1").map(r => r.id)).toEqual(["symbol"])
		expect(getUnmetPasswordRequirements("Ab1!").map(r => r.id)).toEqual(["length"])
	})

	it("does not count whitespace as a symbol", () => {
		expect(getUnmetPasswordRequirements("Abc 123").map(r => r.id)).toEqual(["symbol"])
	})

	it("rejects passwords over the max length", () => {
		expect(getPasswordPolicyError(`Aa1!${"x".repeat(200)}`)).toMatch(/at most 128/)
	})
})

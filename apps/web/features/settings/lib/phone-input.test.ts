import { describe, expect, it } from "vitest"

import { isValidPhoneInput, sanitizePhoneInput } from "@/core/lib/phone-input"

describe("sanitizePhoneInput", () => {
	it("strips letters and keeps phone formatting", () => {
		expect(sanitizePhoneInput("+63 917 abc 1234")).toBe("+63 917  1234")
		expect(sanitizePhoneInput("call+me@now!")).toBe("+")
		expect(sanitizePhoneInput("0917-123-4567")).toBe("0917-123-4567")
	})

	it("keeps only a leading plus", () => {
		expect(sanitizePhoneInput("++639171234567")).toBe("+639171234567")
		expect(sanitizePhoneInput("63+917")).toBe("63917")
	})
})

describe("isValidPhoneInput", () => {
	it("allows empty and Philippine mobiles", () => {
		expect(isValidPhoneInput("")).toBe(true)
		expect(isValidPhoneInput("+63 917 123 4567")).toBe(true)
		expect(isValidPhoneInput("09171234567")).toBe(true)
	})

	it("rejects invalid and non-PH values", () => {
		expect(isValidPhoneInput("123")).toBe(false)
		expect(isValidPhoneInput("hello")).toBe(false)
		expect(isValidPhoneInput("+14155552671")).toBe(false)
	})
})

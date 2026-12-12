import { describe, expect, it } from "vitest"

import { BusinessRegisterSchema } from "./business-register.schema"
import { normalizeRegisterMobile } from "./register-mobile"
import { composeRegisterDisplayName, RegisterSchema } from "./register.schema"

describe("RegisterSchema", () => {
	it("requires first and last name", () => {
		const result = RegisterSchema.safeParse({
			firstName: "",
			middleName: "",
			lastName: "",
			suffix: "",
			email: "a@b.com",
			mobileNumber: "09171234567",
			password: "Password123!",
		})
		expect(result.success).toBe(false)
	})

	it("allows optional middle name and suffix", () => {
		const result = RegisterSchema.safeParse({
			firstName: "Juan",
			middleName: "",
			lastName: "Dela Cruz",
			suffix: "",
			email: "juan@example.com",
			mobileNumber: "09171234567",
			password: "Password123!",
		})
		expect(result.success).toBe(true)
	})

	it("rejects a missing mobile number", () => {
		const result = RegisterSchema.safeParse({
			firstName: "Juan",
			middleName: "",
			lastName: "Dela Cruz",
			suffix: "",
			email: "juan@example.com",
			mobileNumber: "",
			password: "Password123!",
		})
		expect(result.success).toBe(false)
		if (!result.success) {
			expect(
				result.error.issues.some(issue => issue.message === "Contact number is required")
			).toBe(true)
		}
	})

	it("rejects an invalid mobile number", () => {
		const result = RegisterSchema.safeParse({
			firstName: "Juan",
			middleName: "",
			lastName: "Dela Cruz",
			suffix: "",
			email: "juan@example.com",
			mobileNumber: "+14155552671",
			password: "Password123!",
		})
		expect(result.success).toBe(false)
		if (!result.success) {
			expect(
				result.error.issues.some(issue => issue.message.includes("valid Philippine mobile number"))
			).toBe(true)
		}
	})

	it("accepts 09XXXXXXXXX and +63 9XX XXX XXXX", () => {
		for (const mobileNumber of ["09171234567", "+63 917 123 4567", "9171234567", "639171234567"]) {
			const result = RegisterSchema.safeParse({
				firstName: "Juan",
				middleName: "",
				lastName: "Dela Cruz",
				suffix: "",
				email: "juan@example.com",
				mobileNumber,
				password: "Password123!",
			})
			expect(result.success).toBe(true)
			if (result.success) {
				expect(normalizeRegisterMobile(result.data.mobileNumber)).toBe("+639171234567")
			}
		}
	})

	it("rejects non-letter characters in names", () => {
		const result = RegisterSchema.safeParse({
			firstName: "Juan123",
			middleName: "",
			lastName: "Dela Cruz",
			suffix: "",
			email: "juan@example.com",
			mobileNumber: "09171234567",
			password: "Password123!",
		})
		expect(result.success).toBe(false)
	})
})

describe("BusinessRegisterSchema mobile number", () => {
	const base = {
		firstName: "Ana",
		lastName: "Reyes",
		businessName: "Reyes Law",
		email: "ana@reyes.law",
		password: "Password123!",
	}

	it("rejects a missing mobile number", () => {
		expect(BusinessRegisterSchema.safeParse({ ...base, mobileNumber: "" }).success).toBe(false)
	})

	it("rejects an invalid mobile number", () => {
		expect(BusinessRegisterSchema.safeParse({ ...base, mobileNumber: "12345" }).success).toBe(false)
	})

	it("accepts a Philippine mobile number", () => {
		expect(BusinessRegisterSchema.safeParse({ ...base, mobileNumber: "09171234567" }).success).toBe(
			true
		)
	})
})

describe("composeRegisterDisplayName", () => {
	it("joins non-empty name parts", () => {
		expect(
			composeRegisterDisplayName({
				firstName: "Juan",
				middleName: "Santos",
				lastName: "Dela Cruz",
				suffix: "Jr.",
			})
		).toBe("Juan Santos Dela Cruz Jr.")
	})
})

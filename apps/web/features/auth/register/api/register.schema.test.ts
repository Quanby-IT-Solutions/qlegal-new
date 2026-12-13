import { describe, expect, it } from "vitest"

import { composeRegisterDisplayName, RegisterSchema } from "./register.schema"

const validBase = {
	firstName: "Juan",
	middleName: "",
	lastName: "Dela Cruz",
	suffix: "",
	phone: "09171234567",
	email: "juan@example.com",
	password: "Password123!",
}

describe("RegisterSchema", () => {
	it("requires first and last name", () => {
		const result = RegisterSchema.safeParse({
			...validBase,
			firstName: "",
			lastName: "",
		})
		expect(result.success).toBe(false)
	})

	it("allows optional middle name and suffix", () => {
		const result = RegisterSchema.safeParse(validBase)
		expect(result.success).toBe(true)
	})

	it("rejects non-letter characters in names", () => {
		const result = RegisterSchema.safeParse({
			...validBase,
			firstName: "Juan123",
		})
		expect(result.success).toBe(false)
	})

	it("requires a Philippine mobile number", () => {
		expect(RegisterSchema.safeParse({ ...validBase, phone: "" }).success).toBe(false)
		expect(RegisterSchema.safeParse({ ...validBase, phone: "12345" }).success).toBe(false)
		expect(RegisterSchema.safeParse({ ...validBase, phone: "09171234567" }).success).toBe(true)
		expect(RegisterSchema.safeParse({ ...validBase, phone: "+639171234567" }).success).toBe(true)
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

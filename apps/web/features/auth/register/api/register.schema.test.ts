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

	it("allows comma suffixes matching the Jr., III placeholder", () => {
		expect(RegisterSchema.safeParse({ ...validBase, suffix: "Jr., III" }).success).toBe(true)
		expect(RegisterSchema.safeParse({ ...validBase, suffix: "Dr., III" }).success).toBe(true)
	})

	it("requires a Philippine mobile number", () => {
		expect(RegisterSchema.safeParse({ ...validBase, phone: "" }).success).toBe(false)
		expect(RegisterSchema.safeParse({ ...validBase, phone: "12345" }).success).toBe(false)
		expect(RegisterSchema.safeParse({ ...validBase, phone: "097586778689" }).success).toBe(false)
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

	it("keeps comma suffixes in the display name", () => {
		expect(
			composeRegisterDisplayName({
				firstName: "Juan",
				middleName: "",
				lastName: "Dela Cruz",
				suffix: "Jr., III",
			})
		).toBe("Juan Dela Cruz Jr., III")
	})
})

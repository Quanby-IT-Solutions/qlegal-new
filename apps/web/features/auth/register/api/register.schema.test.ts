import { describe, expect, it } from "vitest"

import { composeRegisterDisplayName, RegisterSchema } from "./register.schema"

describe("RegisterSchema", () => {
	it("requires first and last name", () => {
		const result = RegisterSchema.safeParse({
			firstName: "",
			middleName: "",
			lastName: "",
			suffix: "",
			email: "a@b.com",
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
			password: "Password123!",
		})
		expect(result.success).toBe(true)
	})

	it("rejects non-letter characters in names", () => {
		const result = RegisterSchema.safeParse({
			firstName: "Juan123",
			middleName: "",
			lastName: "Dela Cruz",
			suffix: "",
			email: "juan@example.com",
			password: "Password123!",
		})
		expect(result.success).toBe(false)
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

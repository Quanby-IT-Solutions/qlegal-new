import { describe, expect, it } from "vitest"

import { isUserAlreadyExistsError, operatorLandingAuthError } from "./operator-landing-auth"

describe("operatorLandingAuthError", () => {
	it("maps sign-up already-exists to invalid credentials", () => {
		const error = operatorLandingAuthError(
			{ message: "Invalid email or password" },
			{ message: "User already exists. Use another email." },
			"Failed to sign in as super admin"
		)
		expect(error.message).toBe("Invalid username or password.")
	})

	it("detects already-exists from Better Auth codes", () => {
		expect(isUserAlreadyExistsError({ code: "USER_ALREADY_EXISTS" })).toBe(true)
	})
})

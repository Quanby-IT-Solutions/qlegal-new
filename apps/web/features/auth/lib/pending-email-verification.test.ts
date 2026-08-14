import { describe, expect, it } from "vitest"

import { isEmailNotVerifiedAuthError } from "./pending-email-verification"

describe("isEmailNotVerifiedAuthError", () => {
	it("matches Better Auth EMAIL_NOT_VERIFIED", () => {
		expect(isEmailNotVerifiedAuthError({ code: "EMAIL_NOT_VERIFIED", message: "Forbidden" })).toBe(
			true
		)
		expect(isEmailNotVerifiedAuthError({ message: "Email not verified" })).toBe(true)
		expect(isEmailNotVerifiedAuthError({ message: "Invalid email or password" })).toBe(false)
		expect(isEmailNotVerifiedAuthError(null)).toBe(false)
	})
})

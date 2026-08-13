import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("EmailVerificationService PRV-1 source contract", () => {
	const source = readFileSync(join(__dirname, "email-verification.service.ts"), "utf8").replace(
		/\r\n/g,
		"\n"
	)

	it("removes the production-broad guard from dev-only OTP logging", () => {
		expect(source).not.toContain('NODE_ENV !== "production"')
	})

	it("limits email verification OTP logging to development", () => {
		expect(source.match(/env\.NODE_ENV === "development"/g)).toHaveLength(1)
		expect(source).toMatch(
			/if \(env\.NODE_ENV === "development"\) \{\n\t\t\tthis\.log\.log\(\n\t\t\t\t`\[dev-otp] purpose=email_verification/
		)
	})
})

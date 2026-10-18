import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("EmailMfaService PRV-1 source contract", () => {
	const source = readFileSync(join(__dirname, "email-mfa.service.ts"), "utf8").replace(
		/\r\n/g,
		"\n"
	)

	it("removes the production-broad guard from dev-only OTP behavior", () => {
		expect(source).not.toContain('NODE_ENV !== "production"')
	})

	it("limits OTP logging and the dev email-send fallback to development", () => {
		// Two dev-only behaviors, each behind its own guard: the plaintext `[dev-otp]` log line
		// and the send-failure fallback that keeps the OTP alive when no transport is configured
		// locally. Matched in either direction so the guards can live in helpers.
		expect(source.match(/env\.NODE_ENV (?:===|!==) "development"/g)).toHaveLength(2)
		// Every NODE_ENV read must be one of those two guards — nothing gates on a broader env.
		expect(source.match(/env\.NODE_ENV/g)).toHaveLength(2)
		expect(source).toContain("[dev-otp] purpose=login_mfa")
		expect(source).toContain("MFA email send failed in development")
	})
})

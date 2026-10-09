import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * BEN-6 — the source contract for onboarding account creation.
 *
 * Asserted against the source in the style of `email-verification.prv-1.spec.ts`: each of
 * these was a real defect or a real decision, not a style preference.
 */
describe("AccountRegistrationService source contract", () => {
	const source = readFileSync(join(__dirname, "account-registration.service.ts"), "utf8").replace(
		/\r\n/g,
		"\n"
	)

	it("never logs the one-time code", () => {
		// The code is a live credential for the length of its window. Asserted on the
		// *value* rather than on the word: this service legitimately logs messages that
		// mention OTP dispatch, and an assertion that fired on those would be one someone
		// deletes rather than satisfies.
		expect(source).not.toMatch(/\$\{\s*otp\s*\}/)
		expect(source).not.toMatch(/log\.[a-z]+\([^)]*\$\{[^}]*code/i)
	})

	it("matches the address case-insensitively at the column", () => {
		// A missed match is a *second account for the same person* — the outcome ONB-5
		// exists to prevent — and rows here predate this route.
		expect(source).toContain("lower(${users.email})")
	})

	it("rate-limits per address and per caller, not only per caller", () => {
		// Per-IP alone lets a pool of addresses flood one inbox.
		expect(source).toContain("PER_EMAIL_MAX")
		expect(source).toContain("PER_IP_MAX")
		expect(source).toMatch(/this\.perEmail\.allow/)
		expect(source).toMatch(/this\.perIp\.allow/)
	})

	it("does not delegate the limit to Better Auth's, which is inert without a proxy header", () => {
		// `getIp` returns null with no `x-forwarded-for` unless NODE_ENV is development or
		// test, and the limiter returns early on null — so the protection silently does
		// nothing in exactly the deployment nobody checks (`WN-092`).
		expect(source).toContain("FixedWindowLimiter")
	})

	it("answers truthfully when limited rather than erroring the screen", () => {
		// A user who taps Continue twice has done nothing wrong, and ONB-6 offers a resend.
		expect(source).toContain("status: registered ? 'already_registered' : 'accepted'")
	})
})

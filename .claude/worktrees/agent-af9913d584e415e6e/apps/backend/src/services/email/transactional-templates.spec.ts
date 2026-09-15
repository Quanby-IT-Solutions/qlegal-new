import { renderTransactionalEmail } from "./transactional-templates"

jest.mock("@/config/env.config", () => ({
	publicAppUrl: () => "http://localhost:3001",
	privacyPolicyUrl: () => "http://localhost:3001/privacy",
	termsUrl: () => "http://localhost:3001/terms",
}))

describe("password_reset transactional email", () => {
	it("includes the reset link for email and Google accounts", () => {
		const mail = renderTransactionalEmail("password_reset", {
			name: "Elena Notary",
			resetUrl:
				"https://app.example.test/api/v1/auth/reset-password/tok?callbackURL=%2Freset-password",
		})

		expect(mail.subject).toBe("Reset your QLegal password")
		expect(mail.text).toContain("Elena")
		expect(mail.text).toContain("email or Google")
		expect(mail.text).toContain(
			"https://app.example.test/api/v1/auth/reset-password/tok?callbackURL=%2Freset-password"
		)
		expect(mail.html).toContain("Set a new password")
		expect(mail.html).toContain(
			"https://app.example.test/api/v1/auth/reset-password/tok?callbackURL=%2Freset-password"
		)
	})

	it("escapes HTML in the reset URL", () => {
		const mail = renderTransactionalEmail("password_reset", {
			name: "A & B",
			resetUrl: 'https://app.example.test/reset?token=a"onclick=alert(1)',
		})

		expect(mail.html).not.toContain('token=a"onclick')
		expect(mail.html).toContain("token=a&quot;onclick=alert(1)")
	})
})

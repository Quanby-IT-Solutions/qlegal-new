import { renderTransactionalEmail } from "./transactional-templates"

jest.mock("@/config/env.config", () => ({
	publicAppUrl: () => "http://localhost:3201",
	privacyPolicyUrl: () => "http://localhost:3201/privacy",
	termsUrl: () => "http://localhost:3201/terms",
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

describe("ticket status updated transactional email", () => {
	it("renders the ticket transition and a signed-in ticket link", () => {
		const mail = renderTransactionalEmail("ticket_status_updated", {
			ticketId: "42",
			ticketCode: "PAY-42-TICKET",
			subject: "Billing concern",
			category: "Payment",
			previousStatus: "Received",
			newStatus: "In progress",
		})

		expect(mail.subject).toBe("Your support ticket status was updated")
		expect(mail.text).toContain("PAY-42-TICKET")
		expect(mail.text).toContain("Billing concern")
		expect(mail.text).toContain("Payment")
		expect(mail.text).toContain("Received")
		expect(mail.text).toContain("In progress")
		expect(mail.text).toContain("http://localhost:3201/submit-ticket?ticketId=42")
		expect(mail.html).toContain(">View ticket<")
		expect(mail.html).toContain('href="http://localhost:3201/submit-ticket?ticketId=42"')
	})

	it("escapes ticket values inserted into HTML", () => {
		const mail = renderTransactionalEmail("ticket_status_updated", {
			ticketId: "42",
			ticketCode: "PAY-42-<TICKET>",
			subject: '<img src=x onerror="alert(1)">',
			category: "Payment & refunds",
			previousStatus: "Received <script>alert(1)</script>",
			newStatus: 'In "progress"',
		})
		const html = mail.html ?? ""

		expect(html).not.toContain('<img src=x onerror="alert(1)">')
		expect(html).not.toContain("<script>alert(1)</script>")
		expect(html).toContain("PAY-42-&lt;TICKET&gt;")
		expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;")
		expect(html).toContain("Payment &amp; refunds")
		expect(html).toContain("Received &lt;script&gt;alert(1)&lt;/script&gt;")
		expect(html).toContain("In &quot;progress&quot;")
	})
})

describe("deliverability signals in transactional emails", () => {
	// Outlook/SmartScreen scores content after authentication passes. These were all live
	// signals that put MFA codes in Junk: an image hot-linked from an unrelated third-party
	// bucket, a support address on a domain with no DNS, a placeholder phone number, and
	// footer links pointing off to an unrelated site.
	const templates = [
		"login_mfa_otp",
		"email_verification_otp",
		"welcome",
		"password_reset",
	] as const

	it.each(templates)("keeps every reference on our own domain (%s)", template => {
		const mail = renderTransactionalEmail(template, {
			otp: "123456",
			expiresMinutes: "5",
			name: "Ada",
			resetUrl: "https://app.example.test/reset",
		})
		const body = `${mail.text}\n${mail.html ?? ""}`

		expect(body).not.toContain("amazonaws.com")
		expect(body).not.toContain("support@quanby.legal")
		expect(body).not.toContain("8000-0000")
		expect(body).not.toContain("privacy.gov.ph")
	})

	it("serves the logo from the app's own origin so it aligns with the sender domain", () => {
		const mail = renderTransactionalEmail("login_mfa_otp", { otp: "123456", name: "Ada" })

		expect(mail.html).toContain('src="http://localhost:3001/qlegal_long.png"')
		// Outlook blocks remote images by default, so alt text must carry the wordmark.
		expect(mail.html).toContain('alt="Quanby Legal"')
	})
})

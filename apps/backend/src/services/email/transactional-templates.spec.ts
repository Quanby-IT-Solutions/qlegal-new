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

		expect(mail.html).toContain('src="http://localhost:3201/qlegal_long.png"')
		// Outlook blocks remote images by default, so alt text must carry the wordmark.
		expect(mail.html).toContain('alt="Quanby Legal"')
	})
})

describe("appointment lifecycle and void emails", () => {
	const VARS = {
		appointmentTitle: "Deed of Absolute Sale",
		scheduledAt: "2026-10-20T06:30:00.000Z",
		enpName: "Atty. M. Reyes",
		location: "Unit 1203, Tower A, Makati City",
		appointmentUrl: "https://app.test/appointments/abc",
	}

	const lifecycle = [
		"appointment_requested",
		"appointment_confirmed",
		"appointment_declined",
		"appointment_cancelled",
		"appointment_signing_slot_rescheduled",
	] as const

	it.each(lifecycle)("renders %s as a real email, not a variable dump", template => {
		const mail = renderTransactionalEmail(template, VARS)

		// Regression: these templates used to fall through to the default fallback, which emitted
		// the template slug followed by `key: value` lines and no HTML at all.
		expect(mail.text).not.toContain(template)
		expect(mail.text).not.toContain("appointmentTitle:")
		expect(mail.html).toBeTruthy()
		expect(mail.text).toContain("Deed of Absolute Sale")
	})

	it("formats the appointment time for humans in Philippine time", () => {
		const mail = renderTransactionalEmail("appointment_confirmed", VARS)

		// 06:30 UTC is 14:30 in Asia/Manila. The zone is pinned, not taken from the host.
		expect(mail.text).toContain("Tuesday, October 20, 2026 at 2:30 PM (PHT)")
		expect(mail.text).not.toContain("2026-10-20T06:30:00.000Z")
	})

	it("falls back to the raw value rather than printing Invalid Date", () => {
		const mail = renderTransactionalEmail("appointment_confirmed", {
			...VARS,
			scheduledAt: "not-a-date",
		})

		expect(mail.text).toContain("not-a-date")
		expect(mail.text).not.toContain("Invalid Date")
	})

	it("omits empty detail rows instead of printing a bare label", () => {
		const mail = renderTransactionalEmail("appointment_confirmed", {
			appointmentTitle: "Deed of Absolute Sale",
			scheduledAt: "2026-10-20T06:30:00.000Z",
			enpName: "",
			location: "",
		})

		// The old output ended with a dangling "declineReason:" line.
		expect(mail.text).not.toMatch(/^\w[\w ]*:\s*$/m)
		expect(mail.text).not.toContain("Location:")
		expect(mail.text).not.toContain("Notary public:")
	})

	it("shows a reason only on the templates that have one", () => {
		const declined = renderTransactionalEmail("appointment_declined", {
			...VARS,
			declineReason: "Fully booked that week",
		})
		expect(declined.text).toContain("Reason given: Fully booked that week")

		const cancelled = renderTransactionalEmail("appointment_cancelled", {
			...VARS,
			reason: "Client requested a different date",
		})
		expect(cancelled.text).toContain("Reason given: Client requested a different date")

		// A confirmation has no reason to show, even if one is passed through.
		const confirmed = renderTransactionalEmail("appointment_confirmed", {
			...VARS,
			reason: "ignored",
		})
		expect(confirmed.text).not.toContain("Reason given")
	})

	it("mentions the attached calendar file only on the confirmation", () => {
		expect(renderTransactionalEmail("appointment_confirmed", VARS).text).toContain("calendar")
		expect(renderTransactionalEmail("appointment_cancelled", VARS).text).not.toContain(
			"calendar file is attached"
		)
	})

	it("renders the void notice with its reason and a validity warning", () => {
		const mail = renderTransactionalEmail("document_voided", {
			documentTitle: "Deed of Absolute Sale",
			voidedAt: "2026-10-21T02:00:00.000Z",
			reason: "Incorrect party details",
		})

		expect(mail.html).toBeTruthy()
		expect(mail.text).toContain("no longer valid")
		expect(mail.text).toContain("Wednesday, October 21, 2026 at 10:00 AM (PHT)")
		expect(mail.text).toContain("Reason given: Incorrect party details")
	})

	it("escapes HTML in values that reach the markup", () => {
		const mail = renderTransactionalEmail("appointment_cancelled", {
			...VARS,
			appointmentTitle: '<script>alert("x")</script>',
			reason: "a & b",
		})

		expect(mail.html).not.toContain("<script>")
		expect(mail.html).toContain("&lt;script&gt;")
		expect(mail.html).toContain("a &amp; b")
	})
})

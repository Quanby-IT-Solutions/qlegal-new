import { brandById } from "@/common/brand/brand"
import { runWithBrand } from "@/common/brand/brand-context"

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

		expect(mail.subject).toBe("Reset your Quanby Legal password")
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
		expect(mail.text).toContain("http://localhost:3001/submit-ticket?ticketId=42")
		expect(mail.html).toContain(">View ticket<")
		expect(mail.html).toContain('href="http://localhost:3001/submit-ticket?ticketId=42"')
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
		// The product's name, which `SET-3` separates from the company's: the white label
		// changes "QLegal" to "NotarioPH" and leaves "Quanby Legal" on the legal lines.
		// The lockup, which is what the wordmark says.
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

		const rebook = renderTransactionalEmail("appointment_declined", {
			...VARS,
			declineReason: "This notary did not proceed",
			appointmentUrl: "https://example.com/book-appointments?tab=find-notary",
			ctaLabel: "Find a Notary",
		})
		expect(rebook.text).toContain("Find a Notary")
		expect(rebook.text).toContain("https://example.com/book-appointments?tab=find-notary")

		const cancelled = renderTransactionalEmail("appointment_cancelled", {
			...VARS,
			reason: "Client requested a different date",
		})
		expect(cancelled.text).toContain("Reason given: Client requested a different date")
		expect(cancelled.text).toContain("notarization appointment is no longer scheduled")

		const consultationCancelled = renderTransactionalEmail("appointment_cancelled", {
			...VARS,
			appointmentPurpose: "consultation",
			reason: "Lawyer schedule conflict",
		})
		expect(consultationCancelled.subject).toBe("Your consultation was cancelled")
		expect(consultationCancelled.text).toContain("consultation booking is no longer scheduled")
		expect(consultationCancelled.text).toContain("Reason given: Lawyer schedule conflict")
		expect(consultationCancelled.text).toContain("View consultation")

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

	it("renders the monthly notarial book submission confirmation", () => {
		const mail = renderTransactionalEmail("monthly_notarial_book_submitted", {
			name: "Maria Santos",
			bookLabel: "Book 10 — October 2026",
			entryCount: "3",
			submittedAt: "2026-11-05T02:00:00.000Z",
			registryUrl: "https://app.example/registry",
		})

		expect(mail.subject).toContain("Book 10 — October 2026")
		expect(mail.html).toBeTruthy()
		expect(mail.text).toContain("Hello Maria")
		expect(mail.text).toContain("Book 10 — October 2026")
		expect(mail.text).toContain("3 entries")
		expect(mail.text).toContain("https://app.example/registry")
	})

	it("is drawn in the brand's own colours, not one fixed palette (SET-3)", () => {
		// The templates shipped with QLegal's purple and pink hard-coded, so a NotarioPH user
		// got the white label's name and wordmark inside the other brand's colours — which
		// reads as a page that half-loaded.
		const notario = runWithBrand(brandById("notarioph"), () =>
			renderTransactionalEmail("login_mfa_otp", { otp: "123456", name: "Ada" })
		)
		const qlegal = renderTransactionalEmail("login_mfa_otp", { otp: "123456", name: "Ada" })

		// NotarioPH's own kit — the navy, royal blue and red `notarioph-theme.css` sets as
		// CSS variables, so the mail and the page it links to are drawn in one palette.
		expect(notario.html).toContain("#2F6BFF")
		expect(notario.html).toContain("#0B2A68")
		expect(notario.html).toContain("#D71920")
		expect(notario.html).not.toContain("#8B30EC")
		// And Quanby Legal keeps its violet and magenta.
		expect(qlegal.html).toContain("#8B30EC")
		expect(qlegal.html).toContain("#D91F8C")
		expect(qlegal.html).not.toContain("#0B2A68")
	})

	it("wears the brand of the request it was sent from, with no caller changes (SET-3)", () => {
		// The OTP mails take no brand argument and never will: every sender in the codebase
		// would have had to learn about brands for the wordmark to be right. Rendered inside
		// the request, the template reads the door the user came through.
		const notario = runWithBrand(brandById("notarioph"), () =>
			renderTransactionalEmail("login_mfa_otp", { otp: "123456", name: "Ada" })
		)

		expect(notario.html).toContain("https://notario.ph/notarioph-logo-header.png")
		expect(notario.html).toContain('alt="Notario.PH by QLegal"')
		expect(notario.html).not.toContain("qlegal_long.png")
		// The company behind the white label is unchanged, and the legal line still says so.
		expect(notario.html).toContain("Quanby Legal. All rights reserved.")
	})

	it("serves the white label's wordmark from the white label's own origin", () => {
		// Not `PUBLIC_APP_URL`: one backend, one env, two front doors — the process's own
		// public URL is whichever brand it was configured with, and a logo served from the
		// wrong origin is both off-brand and worse for deliverability.
		const notario = runWithBrand(brandById("notarioph"), () =>
			renderTransactionalEmail("welcome", { name: "Maria" })
		)

		expect(notario.subject).toBe("Welcome to Notario.PH by QLegal")
		expect(notario.text).toContain("Get started: https://notario.ph")
	})

	it("welcomes a user in the brand they signed up through (SET-3)", () => {
		// One backend serves both front doors, so the template's fixed "Quanby Legal", its
		// `publicAppUrl()` link and the QLegal wordmark were reaching people who had only
		// ever seen NotarioPH.
		const mail = renderTransactionalEmail("welcome", {
			name: "Maria",
			brandName: "NotarioPH",
			brandOperator: "Quanby Legal",
			appUrl: "https://notario.ph",
			logoPath: "/notarioph_long.png",
		})

		expect(mail.subject).toBe("Welcome to NotarioPH")
		expect(mail.text).toContain("Thanks for joining NotarioPH")
		expect(mail.text).toContain("https://notario.ph")
		expect(mail.text).not.toContain("Welcome to Quanby Legal")
		expect(mail.html).toContain("https://notario.ph/notarioph_long.png")
		// The company behind the white label does not change — legal lines still name it.
		expect(mail.text).toContain("Quanby Legal. All rights reserved.")
	})

	it("falls back to QLegal when the caller names no brand", () => {
		// Every other sender passes no brand: outside a request there is nothing to read, and
		// the default brand is what the product shipped as.
		const mail = renderTransactionalEmail("welcome", { name: "Maria" })

		// Unchanged for the brand the product shipped as: its name and its operator are the
		// same company. The split only shows under the white label, where "NotarioPH by
		// Qlegal" is the name and "Quanby Legal" stays on the legal lines.
		expect(mail.subject).toBe("Welcome to Quanby Legal")
		expect(mail.text).toContain("Quanby Legal. All rights reserved.")
		expect(mail.html).toContain("/qlegal_long.png")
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

describe("quote lifecycle transactional emails", () => {
	const VARS = {
		name: "Ada Client",
		enpName: "Atty. M. Reyes",
		clientName: "Ada Client",
		title: "Deed of Absolute Sale",
		totalPhp: "1,500",
		roleLabel: "notary",
		reviewUrl: "http://localhost:3001/upload-document/abc",
	}

	it.each([
		"upload_needs_quote",
		"upload_needs_quote_enp",
		"quote_sent",
		"quote_sent_enp",
	] as const)("renders %s as a real email, not a variable dump", template => {
		const mail = renderTransactionalEmail(template, VARS)

		expect(mail.text).not.toContain(`${template}\n`)
		expect(mail.text).not.toContain("title:")
		expect(mail.text).toContain("Deed of Absolute Sale")
		expect(mail.subject.length).toBeGreaterThan(0)
	})

	it("tells the client when a notary does not accept their upload", () => {
		const mail = renderTransactionalEmail("upload_not_accepted", {
			...VARS,
			reason: "The scan is unreadable.",
		})

		expect(mail.subject).toBe("A notary did not accept your upload")
		expect(mail.text).toContain("Atty. M. Reyes did not accept")
		expect(mail.text).toContain("Deed of Absolute Sale")
		expect(mail.text).toContain("The scan is unreadable.")
		expect(mail.text).toContain("still open")
		expect(mail.text).toContain("http://localhost:3001/upload-document/abc")
	})

	it("tells the client a quote is waiting and the ENP that one is needed", () => {
		const client = renderTransactionalEmail("upload_needs_quote", VARS)
		expect(client.subject).toBe("Your upload is waiting for a quote")
		expect(client.text).toContain("Atty. M. Reyes has been notified to send a quote")

		const enp = renderTransactionalEmail("upload_needs_quote_enp", VARS)
		expect(enp.subject).toBe("An upload needs a quote from you")
		expect(enp.text).toContain("Ada Client submitted")
		expect(enp.text).toContain("waiting for your quote")
		expect(enp.text).not.toContain("QR code")
	})

	it("tells the ENP when the client booked via their QR code", () => {
		const enp = renderTransactionalEmail("upload_needs_quote_enp", {
			...VARS,
			viaQrInvite: "yes",
		})
		expect(enp.subject).toBe("A client booked you via your QR code")
		expect(enp.text).toContain("booked you directly using your QR code")
		expect(enp.text).toContain("Ada Client")
		expect(enp.text).toContain("Deed of Absolute Sale")
		expect(enp.text).toContain("http://localhost:3001/upload-document/abc")
	})

	it("tells the ENP when a directed client upload failed", () => {
		const mail = renderTransactionalEmail("failed_client_upload_attempt", {
			...VARS,
			clientEmail: "ada@example.com",
			reason: "That time is no longer available.",
			proposedSlot: "2026-11-24T14:00:00.000Z",
			viaQrInvite: "yes",
		})
		expect(mail.subject).toBe("A client tried to upload but it did not go through")
		expect(mail.text).toContain("Ada Client")
		expect(mail.text).toContain("ada@example.com")
		expect(mail.text).toContain("using your QR code")
		expect(mail.text).toContain("That time is no longer available.")
	})

	it("tells both sides when a quote was sent", () => {
		const client = renderTransactionalEmail("quote_sent", VARS)
		expect(client.subject).toBe("Your notary sent a quote")
		expect(client.text).toContain("sent a quote")
		expect(client.text).toContain("₱1,500")

		const enp = renderTransactionalEmail("quote_sent_enp", VARS)
		expect(enp.subject).toBe("Your quote was sent to the client")
		expect(enp.text).toContain("was sent to Ada Client")
		expect(enp.text).toContain("₱1,500")

		const deadline = renderTransactionalEmail("quote_payment_deadline", {
			...VARS,
			windowLabel: "1 hour",
			deadlineAt: "Oct 29, 2026, 9:00 AM",
		})
		expect(deadline.subject).toBe("Your notary sent a payment notice")
		expect(deadline.text).toContain("sent a payment notice")
		expect(deadline.text).toContain("1 hour to pay")
		expect(deadline.text).toContain("Oct 29, 2026, 9:00 AM")
	})

	it("tells the client when the notary starts a payment deadline", () => {
		const mail = renderTransactionalEmail("quote_payment_deadline", {
			name: "Ada Client",
			enpName: "Atty. M. Reyes",
			title: "Deed of Absolute Sale",
			windowLabel: "2 hours",
			deadlineAt: "Oct 29, 2026, 6:00 PM",
			reviewUrl: "http://localhost:3001/appointments/apt_1",
		})

		expect(mail.subject).toBe("Your notary sent a payment notice")
		expect(mail.text).toContain("sent a payment notice")
		expect(mail.text).toContain("2 hours")
		expect(mail.text).toContain("Pay by Oct 29, 2026, 6:00 PM")
		expect(mail.text).toContain("http://localhost:3001/appointments/apt_1")
	})

	it("tells the client when the notary replaces the payment window", () => {
		const mail = renderTransactionalEmail("quote_payment_deadline", {
			name: "Ada Client",
			enpName: "Atty. M. Reyes",
			title: "Deed of Absolute Sale",
			windowLabel: "30 minutes",
			deadlineAt: "Oct 29, 2026, 6:30 PM",
			replaced: "yes",
			reviewUrl: "http://localhost:3001/appointments/apt_1",
		})

		expect(mail.subject).toBe("Your notary updated the payment deadline")
		expect(mail.text).toContain("replaced the payment window")
		expect(mail.text).toContain("30 minutes from now")
	})

	it("reminds the client to complete an open-pool upload before it expires", () => {
		const mail = renderTransactionalEmail("open_pool_upload_completeness_reminder", {
			name: "Ada Client",
			title: "Deed of Absolute Sale",
			hoursLeft: "12",
			reviewUrl: "http://localhost:3001/upload-document/review_1",
		})

		expect(mail.subject).toBe("Please review your uploaded document")
		expect(mail.text).toContain("update your information in the file")
		expect(mail.text).toContain("ENP will be able to view your completed document")
		expect(mail.text).toContain("about 12 hours remaining")
		expect(mail.text).toContain("http://localhost:3001/upload-document/review_1")
	})

	it("tells the client to re-upload after open-pool retention expires", () => {
		const mail = renderTransactionalEmail("open_pool_upload_expired", {
			name: "Ada Client",
			title: "Deed of Absolute Sale",
			uploadUrl: "http://localhost:3001/upload-document",
		})

		expect(mail.subject).toBe("Your upload expired — please upload again")
		expect(mail.text).toContain("not claimed by a notary within 24 hours")
		expect(mail.text).toContain("upload a new document")
		expect(mail.text).toContain("http://localhost:3001/upload-document")
	})
})

describe("kyc_incomplete_outreach transactional email", () => {
	it("explains incomplete KYC and points to support center plus support email", () => {
		const mail = renderTransactionalEmail("kyc_incomplete_outreach", {
			name: "Maria Santos",
			supportUrl: "https://support.notario.ph/",
			supportEmail: "support@notario.ph",
			profileUrl: "https://notario.ph/profile?focus=kyc",
			brandName: "Notario.PH by QLegal",
			brandShortName: "Notario.PH",
		})
		expect(mail.subject).toBe("Help with your identity verification — Notario.PH")
		expect(mail.text).toContain("We can help finish your identity verification")
		expect(mail.text).toContain(
			"Good day Maria, this is Technical Support from Notario.PH by QLegal."
		)
		expect(mail.text).toContain("identity verification did not complete")
		expect(mail.text).toContain("https://support.notario.ph/")
		expect(mail.text).toContain("support@notario.ph")
		expect(mail.text).toContain("Retry identity verification")
		expect(mail.text).toContain("https://notario.ph/profile?focus=kyc")
	})
})

describe("kyc decision notices", () => {
	it("sends the approved declined sentence once, with the ticket link", () => {
		const ticketUrl =
			"https://support.notario.ph/contact?category=identity&message=Verification%20reference%3A%20hv-1"
		const body = `We couldn't verify your identity: your ID photo was unclear or incomplete. You can retake your verification anytime. Need help? File a ticket with our support team: ${ticketUrl}`
		const mail = renderTransactionalEmail("kyc_declined", {
			name: "Maria Santos",
			body,
			ticketUrl,
			brandShortName: "Notario.PH",
		})
		expect(mail.subject).toBe("We couldn't verify your identity — Notario.PH")
		expect(mail.text).toContain(body)
		expect(mail.text).toContain(ticketUrl)
		expect(mail.text?.toLowerCase()).not.toContain("pro bono")
		expect(mail.text?.toLowerCase()).not.toContain("office hour")
		expect(mail.text).not.toContain("ID blurred")
	})

	it("sends the approved under-review sentence", () => {
		const ticketUrl = "https://support.notario.ph/contact?category=identity"
		const body = `Your identity verification is under review by our team. This page and your email will update as soon as it's decided. No action needed. Questions? File a ticket: ${ticketUrl}`
		const mail = renderTransactionalEmail("kyc_under_review", {
			name: "Maria Santos",
			body,
			ticketUrl,
			brandShortName: "Notario.PH",
		})
		expect(mail.subject).toBe("Your identity verification is under review — Notario.PH")
		expect(mail.text).toContain(body)
		expect(mail.text?.toLowerCase()).not.toContain("office hour")
	})
})

describe("enp_commission_certificate_revoked transactional email (T-007)", () => {
	const vars = {
		name: "Ana Cruz",
		revokedAtIso: "2026-11-17T01:41:00.000Z",
		reason: 'Mismatch <script>alert("x")</script> & SC record',
	}

	it("renders the exact copy, PHT time, reason and replacement link", () => {
		const mail = renderTransactionalEmail("enp_commission_certificate_revoked", vars)
		expect(mail.subject).toBe("Your ENP commission certificate approval was revoked")
		expect(mail.text).toContain("Your commission certificate approval was revoked")
		expect(mail.text).toContain(
			"Hello Ana, your platform approval for notarization was revoked. You can still hold consultations."
		)
		expect(mail.text).toContain("9:41 AM")
		expect(mail.text).toContain("PHT")
		expect(mail.text).toContain("Unavailable. No new notarial steps or room admission.")
		expect(mail.text).toContain("Available as usual.")
		expect(mail.text).toContain("Kept. Bookings are not cancelled or refunded automatically.")
		expect(mail.text).toContain("Submit replacement certificate")
		expect(mail.text).toContain("/profile?focus=commission-certificate")
		expect(mail.text).toContain("This is a one-time notice.")
	})

	it("escapes the superadmin's reason", () => {
		const mail = renderTransactionalEmail("enp_commission_certificate_revoked", vars)
		expect(mail.html).not.toContain("<script>")
		expect(mail.html).toContain("&lt;script&gt;")
	})
})

describe("enp_commission_certificate_uploaded_for_you transactional email (T-007)", () => {
	it("says it was uploaded and approved, and what still pauses notarization", () => {
		const mail = renderTransactionalEmail("enp_commission_certificate_uploaded_for_you", {
			name: "Lito Reyes",
			approvedAtIso: "2026-11-17T04:10:00.000Z",
			missing: "Roll number, NPN number, Validity date",
		})
		expect(mail.subject).toBe("Your ENP commission certificate was uploaded and approved")
		expect(mail.text).toContain("Your commission certificate was uploaded and approved")
		expect(mail.text).toContain(
			"Hello Lito, the QLegal team uploaded your commission status certificate for you and approved it. You don't need to upload it yourself."
		)
		expect(mail.text).toContain("12:10 PM")
		expect(mail.text).toContain("Paused until you add: Roll number, NPN number, Validity date.")
		expect(mail.text).toContain("Available as usual.")
		expect(mail.text).toContain("Complete your credentials")
		expect(mail.text).toContain("/profile?focus=commission-certificate")
		expect(mail.text).toContain(
			"This is a one-time notice. If you didn't expect this, contact support."
		)
	})

	it("reads as ready when nothing is missing", () => {
		const mail = renderTransactionalEmail("enp_commission_certificate_uploaded_for_you", {
			name: "Lito",
			approvedAtIso: "2026-11-17T04:10:00.000Z",
			missing: "",
		})
		expect(mail.text).toContain("Available once your other notarial credentials are complete.")
		expect(mail.text).toContain("Review your certificate")
	})
})

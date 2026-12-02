import {
	buildCorrectedSignerInviteEmail,
	buildWithdrawnSignerNoticeEmail,
} from "./signer-email-correction-emails"

const NEW_EMAIL = "principal@example.com"
const OLD_EMAIL = "principal1@example.com"
const INVITE_URL = `https://app.example/quicksign?recipientId=slot-1&inviteToken=s3cret-tok&projectId=project-1`

const invite = () =>
	buildCorrectedSignerInviteEmail({
		recipientName: "Ada Lovelace",
		enpName: "Atty. Nora Reyes",
		documentTitle: "Special Power of Attorney",
		signDocumentUrl: INVITE_URL,
	})

const withdrawal = () =>
	buildWithdrawnSignerNoticeEmail({
		recipientName: "Ada Lovelace",
		enpName: "Atty. Nora Reyes",
		documentTitle: "Special Power of Attorney",
	})

describe("corrected signer invite (QUA-715)", () => {
	it("carries the fresh link, the signer, the notary and the document", () => {
		const mail = invite()
		expect(mail.subject).toContain("Atty. Nora Reyes")
		expect(mail.subject).toContain("Special Power of Attorney")
		for (const body of [mail.text, mail.html]) {
			expect(body).toContain("Ada Lovelace")
			expect(body).toContain("Special Power of Attorney")
			expect(body).toContain("inviteToken=s3cret-tok")
		}
		expect(mail.text).toContain(INVITE_URL)
		// The href is HTML-escaped (&amp;), which a browser resolves back to the
		// link above — the text body keeps the raw form for plain-text clients.
		expect(mail.html).toContain(INVITE_URL.replaceAll("&", "&amp;"))
	})

	it("says the earlier link stopped working", () => {
		expect(invite().text).toContain("no longer works")
	})
})

describe("withdrawn signer notice (QUA-715)", () => {
	it("never names the address the request moved to (PRD D33)", () => {
		const mail = withdrawal()
		for (const part of [mail.subject, mail.text, mail.html]) {
			expect(part).not.toContain(NEW_EMAIL)
		}
	})

	it("carries no signing link at all", () => {
		const mail = withdrawal()
		expect(mail.text).not.toContain("inviteToken")
		expect(mail.html).not.toContain("inviteToken")
		expect(mail.text).not.toContain("http")
		expect(mail.html).not.toContain("<a ")
	})

	it("tells the reader their access ended and nothing was recorded as their signature", () => {
		const mail = withdrawal()
		expect(mail.subject).toContain("withdrawn")
		expect(mail.text).toContain("access to that signing session has ended")
		expect(mail.text).toContain("nothing you may have done in the session was recorded")
	})
})

describe("brand copy (QUA-715)", () => {
	it("says Notario.PH by Qlegal and Quanby Solutions, Inc. with no suffix, and never Quanby Legal", () => {
		for (const mail of [invite(), withdrawal()]) {
			for (const body of [mail.text, mail.html]) {
				expect(body).toContain("Notario.PH by Qlegal")
				expect(body).toContain("Quanby Solutions, Inc.")
				// BUG-013's string must not spread into new copy.
				expect(body).not.toContain("Quanby Legal")
				// No suffix after the product name (e.g. "… by Qlegal — Electronic Notarization").
				expect(body).not.toMatch(/Notario\.PH by Qlegal\s*[—–-]\s*\S/)
			}
		}
	})

	it("escapes a signer name that contains markup", () => {
		const mail = buildCorrectedSignerInviteEmail({
			recipientName: '<script>alert("x")</script>',
			enpName: "Atty. Nora Reyes",
			documentTitle: "Deed of Sale & Transfer",
			signDocumentUrl: INVITE_URL,
		})
		expect(mail.html).not.toContain("<script>")
		expect(mail.html).toContain("&lt;script&gt;")
		expect(mail.html).toContain("Deed of Sale &amp; Transfer")
	})

	it("addresses the two mailboxes differently", () => {
		// The same correction must not send the same message to both sides.
		expect(invite().subject).not.toBe(withdrawal().subject)
		expect(OLD_EMAIL).not.toBe(NEW_EMAIL)
	})
})

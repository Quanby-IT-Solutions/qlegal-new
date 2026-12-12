import { buildNotarizedRevisionNoticeEmail } from "./notarized-revision-notice-email"

const ARGS = {
	documentTitle: "Special Power <of> Attorney",
	reason: "Corrected the principal's ID number <typo>",
	newCode: "QS-AAAAA-BBBBB",
	previousCode: "QS-CCCCC-DDDDD",
	verifyUrl: "https://app.example/verify/document?code=QS-AAAAA-BBBBB",
}

describe("T-015 corrected copy notice email", () => {
	it("shows the reason and both codes, escaped, and never names the issuer", () => {
		const email = buildNotarizedRevisionNoticeEmail({ ...ARGS, includePasswordNote: true })
		expect(email.subject).toContain("Corrected copy issued")
		expect(email.text).toContain("Reason: Corrected the principal's ID number <typo>")
		expect(email.text).toContain("QS-AAAAA-BBBBB")
		expect(email.text).toContain("QS-CCCCC-DDDDD")
		expect(email.html).toContain("&lt;typo&gt;")
		expect(email.html).not.toContain("<typo>")
		for (const body of [email.text, email.html]) {
			expect(body.toLowerCase()).not.toMatch(/maxwell|super admin|super_admin/)
		}
		expect(email.filename).toMatch(/corrected-QS-AAAAA-BBBBB\.pdf$/)
		expect(email.filename).not.toMatch(/[<>]/)
	})

	it("ENP and principals get the password reminder; witnesses do not", () => {
		expect(
			buildNotarizedRevisionNoticeEmail({ ...ARGS, includePasswordNote: true }).text
		).toContain("same document password")
		expect(
			buildNotarizedRevisionNoticeEmail({ ...ARGS, includePasswordNote: false }).text
		).not.toMatch(/password/i)
		expect(
			buildNotarizedRevisionNoticeEmail({
				...ARGS,
				includePasswordNote: true,
				passwordRotated: true,
			}).text
		).toContain("new verification-page password")
	})

	it("never tells the ENP to ask their notary for a rotated password", () => {
		const enp = buildNotarizedRevisionNoticeEmail({
			...ARGS,
			includePasswordNote: true,
			passwordRotated: true,
			recipientIsEnp: true,
		})
		for (const body of [enp.text, enp.html]) {
			expect(body).not.toContain("Ask your notary")
			expect(body).toContain("new verification-page password")
		}
		const principal = buildNotarizedRevisionNoticeEmail({
			...ARGS,
			includePasswordNote: true,
			passwordRotated: true,
		})
		expect(principal.text).toContain("Ask your notary for it.")
	})

	it("T-015b: a certificate correction adds the field-names line, never values", () => {
		const line = "Certificate details corrected: Act type, ENP name."
		const mail = buildNotarizedRevisionNoticeEmail({
			...ARGS,
			includePasswordNote: false,
			certificateLine: line,
		})
		for (const body of [mail.text, mail.html]) {
			expect(body).toContain(line)
			expect(body).not.toMatch(/maxwell|Operations Admin/i)
		}
		expect(mail.text.indexOf(line)).toBeLessThan(mail.text.indexOf("Reason:"))
		expect(
			buildNotarizedRevisionNoticeEmail({ ...ARGS, includePasswordNote: false }).text
		).not.toContain("Certificate details corrected")
	})
})

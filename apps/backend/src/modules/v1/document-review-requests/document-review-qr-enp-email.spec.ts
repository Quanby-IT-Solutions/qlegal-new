import { readFileSync } from "node:fs"
import { join } from "node:path"

import { renderTransactionalEmail } from "@/services/email/transactional-templates"

jest.mock("@/config/env.config", () => ({
	publicAppUrl: () => "http://localhost:3001",
	privacyPolicyUrl: () => "http://localhost:3001/privacy",
	termsUrl: () => "http://localhost:3001/terms",
}))

describe("ENP email when a client books via QR", () => {
	const createSource = readFileSync(
		join(__dirname, "document-review-requests.service.ts"),
		"utf8"
	)

	it("create path emails the ENP and marks QR invite bookings", () => {
		expect(createSource).toContain("enpClientInviteToken")
		expect(createSource).toContain("notifyUploadNeedsQuote")
		expect(createSource).toContain("viaQrInvite")
		expect(createSource).toContain('upload_needs_quote_enp')
		expect(createSource).toMatch(
			/Boolean\(input\.enpClientInviteToken\?\.trim\(\)\)/
		)
	})

	it("does not change directory-pick email copy when viaQrInvite is omitted", () => {
		const mail = renderTransactionalEmail("upload_needs_quote_enp", {
			name: "Atty. Test",
			clientName: "Client One",
			title: "Affidavit",
			reviewUrl: "https://example.test/upload-document/1",
		})
		expect(mail.subject).toBe("An upload needs a quote from you")
		expect(mail.text).not.toMatch(/QR code/i)
	})

	it("uses QR booking subject and body when viaQrInvite is yes", () => {
		const mail = renderTransactionalEmail("upload_needs_quote_enp", {
			name: "Atty. Test",
			clientName: "Client One",
			title: "Affidavit",
			reviewUrl: "https://example.test/upload-document/1",
			viaQrInvite: "yes",
		})
		expect(mail.subject).toBe("A client booked you via your QR code")
		expect(mail.text).toContain("using your QR code")
		expect(mail.text).toContain("https://example.test/upload-document/1")
	})
})

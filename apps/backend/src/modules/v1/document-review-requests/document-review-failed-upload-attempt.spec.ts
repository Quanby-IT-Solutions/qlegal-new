import { readFileSync } from "node:fs"
import { join } from "node:path"

import { renderTransactionalEmail } from "@/services/email/transactional-templates"

jest.mock("@/config/env.config", () => ({
	publicAppUrl: () => "http://localhost:3001",
	privacyPolicyUrl: () => "http://localhost:3001/privacy",
	termsUrl: () => "http://localhost:3001/terms",
}))

describe("failed directed upload attempt", () => {
	const serviceSource = readFileSync(join(__dirname, "document-review-requests.service.ts"), "utf8")
	const controllerSource = readFileSync(
		join(__dirname, "document-review-requests.controller.ts"),
		"utf8"
	)

	it("records CONFLICT on directed create and lists attempts for the ENP", () => {
		expect(serviceSource).toContain("recordFailedDirectedUploadAttempt")
		expect(serviceSource).toContain("enpFailedUploadAttempts")
		expect(serviceSource).toContain("failed_client_upload_attempt")
		expect(serviceSource).toContain("document-review:failed-upload-attempt")
		expect(serviceSource).toContain("listFailedUploadAttempts")
		expect(controllerSource).toContain("listFailedUploadAttempts")
		expect(serviceSource).toMatch(
			/error\.code === ["']CONFLICT["'][\s\S]*recordFailedDirectedUploadAttempt/
		)
	})

	it("emails the ENP with client contact and reason", () => {
		const mail = renderTransactionalEmail("failed_client_upload_attempt", {
			name: "Atty. Test",
			clientName: "Client One",
			clientEmail: "client@example.com",
			title: "Affidavit",
			reason: "That time is no longer available.",
			proposedSlot: "2026-11-24T14:00:00.000Z",
			viaQrInvite: "yes",
		})
		expect(mail.subject).toBe("A client tried to upload but it did not go through")
		expect(mail.text).toContain("Client One")
		expect(mail.text).toContain("client@example.com")
		expect(mail.text).toContain("using your QR code")
		expect(mail.text).toContain("That time is no longer available.")
		expect(mail.text).toContain("2026-11-24T14:00:00.000Z")
	})
})

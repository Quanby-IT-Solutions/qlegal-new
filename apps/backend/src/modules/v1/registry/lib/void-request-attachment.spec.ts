import { readFileSync } from "node:fs"
import { join } from "node:path"

import { isValidVoidRequestAttachment } from "./void-request-attachment"

const validFile = {
	ownerUserId: "client-1",
	purpose: "void_request_attachment",
	mime: "application/pdf",
	subOrgId: "enp-org",
}

describe("isValidVoidRequestAttachment", () => {
	it("accepts the client's own PDF stored under the ENP sub-org", () => {
		expect(isValidVoidRequestAttachment(validFile, "client-1", "enp-org")).toBe(true)
	})

	it("rejects a missing file or ENP sub-org", () => {
		expect(isValidVoidRequestAttachment(null, "client-1", "enp-org")).toBe(false)
		expect(isValidVoidRequestAttachment(validFile, "client-1", null)).toBe(false)
	})

	it("rejects a file owned by another user", () => {
		expect(isValidVoidRequestAttachment(validFile, "someone-else", "enp-org")).toBe(false)
	})

	it("rejects a file with the wrong purpose", () => {
		expect(
			isValidVoidRequestAttachment(
				{ ...validFile, purpose: "appointment_attachment" },
				"client-1",
				"enp-org"
			)
		).toBe(false)
	})

	it("rejects non-PDF files", () => {
		expect(
			isValidVoidRequestAttachment({ ...validFile, mime: "image/png" }, "client-1", "enp-org")
		).toBe(false)
	})

	it("rejects a file stored outside the ENP sub-org", () => {
		expect(
			isValidVoidRequestAttachment({ ...validFile, subOrgId: "client-org" }, "client-1", "enp-org")
		).toBe(false)
	})
})

describe("RegistryService void request attachment wiring", () => {
	const source = readFileSync(join(__dirname, "..", "registry.service.ts"), "utf8")

	it("validates and persists the optional attachment", () => {
		expect(source).toContain("assertVoidRequestAttachment(attachmentFileId")
		expect(source).toContain("voidRequestAttachmentFileId: attachmentFileId")
	})
})

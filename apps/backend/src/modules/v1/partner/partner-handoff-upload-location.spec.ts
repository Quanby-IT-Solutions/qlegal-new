import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * The DMS handoff is exempt from upload location enforcement (owner decision). The bypass must be
 * set by server code only (AC-58/AC-59/AC-60).
 */
const handoffSource = readFileSync(join(__dirname, "partner-documents.service.ts"), "utf8")

describe("PartnerDocumentsService.submitHandoff upload location bypass", () => {
	it("calls reviews.create with the server-side bypass literal", () => {
		const calls = handoffSource.match(/this\.reviews\.create\(([^)]*)\)/g) ?? []
		expect(calls).toEqual(["this.reviews.create(ctx, input, { skipUploadLocationCheck: true })"])
	})

	it("does not read the bypass from anything request- or row-derived", () => {
		const uses = handoffSource.match(/skipUploadLocationCheck[^\n]*/g) ?? []
		for (const use of uses) {
			expect(use).toMatch(/skipUploadLocationCheck: true/)
		}
		expect(handoffSource).not.toMatch(/skipUploadLocationCheck:(?!\s*true)/)
	})

	it("does not run the guard itself (no pre-flight, no page gate)", () => {
		expect(handoffSource).not.toContain("assertUploadLocationVerified")
	})
})

import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("ensureDoconchainProjectForMeetingDocument password contract", () => {
	const source = readFileSync(join(__dirname, "../appointments.service.ts"), "utf8")
	const start = source.indexOf("private async ensureDoconchainProjectForMeetingDocument(")
	const end = source.indexOf("private async assertEnpInSessionForMeetingDocument(")
	const method = source.slice(start, end)

	it("is present in appointments.service", () => {
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
	})

	it("uses decideMeetingDcPasswordAction instead of inventing a post-plot DB password", () => {
		expect(method).toMatch(/decideMeetingDcPasswordAction/)
		expect(method).toMatch(/resolveDoconchainDocumentPassword/)
		expect(method).not.toMatch(/sealed PDF may open without a password/)
		expect(method).toMatch(/missing_password|recreating file=/)
	})

	it("always sends a resolved documentPassword into createDoconchainProjectWithEnbStamp", () => {
		expect(method).toMatch(/createDoconchainProjectWithEnbStamp\(/)
		expect(method).toMatch(/documentPassword,\s*\n\s*\}/)
		expect(method).toMatch(
			/DocOnChain project create returned an empty document_password/
		)
	})
})

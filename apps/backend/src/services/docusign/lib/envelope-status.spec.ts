import { isDocusignEnvelopeAlreadySent } from "./envelope-status"

describe("isDocusignEnvelopeAlreadySent", () => {
	it("is true for every state past draft, which cannot be re-tagged", () => {
		// Pressing Send in Sender View ships the envelope; asking for a plot link
		// afterwards previously produced "Request failed with status code 400".
		for (const status of ["sent", "delivered", "completed", "signed"]) {
			expect(isDocusignEnvelopeAlreadySent(status)).toBe(true)
		}
	})

	it("is false for a draft, so first-time plotting still opens Sender View", () => {
		expect(isDocusignEnvelopeAlreadySent("created")).toBe(false)
	})

	it("is false for voided or declined — those are not 'sent and taggable'", () => {
		expect(isDocusignEnvelopeAlreadySent("voided")).toBe(false)
		expect(isDocusignEnvelopeAlreadySent("declined")).toBe(false)
	})

	it("tolerates the casing and padding DocuSign returns", () => {
		expect(isDocusignEnvelopeAlreadySent("  Sent ")).toBe(true)
		expect(isDocusignEnvelopeAlreadySent("COMPLETED")).toBe(true)
	})

	it("is false for missing status rather than blocking plotting", () => {
		expect(isDocusignEnvelopeAlreadySent(null)).toBe(false)
		expect(isDocusignEnvelopeAlreadySent(undefined)).toBe(false)
		expect(isDocusignEnvelopeAlreadySent("")).toBe(false)
	})
})

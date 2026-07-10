import { generateDoconchainDocumentPassword } from "./generate-doconchain-document-password"

describe("generateDoconchainDocumentPassword", () => {
	it("returns a 12-character password without spaces", () => {
		const password = generateDoconchainDocumentPassword()
		expect(password).toHaveLength(12)
		expect(password).not.toMatch(/\s/)
	})
})

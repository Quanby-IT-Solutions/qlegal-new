import {
	generateDoconchainDocumentPassword,
	resolveDoconchainDocumentPassword,
} from "./generate-doconchain-document-password"

describe("generateDoconchainDocumentPassword", () => {
	it("returns a 12-character password without spaces", () => {
		const password = generateDoconchainDocumentPassword()
		expect(password).toHaveLength(12)
		expect(password).not.toMatch(/\s/)
	})
})

describe("resolveDoconchainDocumentPassword", () => {
	it("prefers an explicit non-empty password", () => {
		expect(resolveDoconchainDocumentPassword("  abcDEF123456  ")).toBe("abcDEF123456")
	})

	it("always returns a non-empty generated password when none is provided", () => {
		const password = resolveDoconchainDocumentPassword()
		expect(password.length).toBeGreaterThanOrEqual(8)
		expect(password).not.toMatch(/\s/)
	})

	it("ignores blank explicit values", () => {
		const password = resolveDoconchainDocumentPassword("   ")
		expect(password.length).toBeGreaterThanOrEqual(8)
	})
})

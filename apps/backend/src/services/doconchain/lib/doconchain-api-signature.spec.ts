import { generateDoconchainApiSignature } from "./doconchain-api-signature"

describe("generateDoconchainApiSignature", () => {
	it("returns a stable hex HMAC-SHA256 of the email with the client secret", () => {
		const sig = generateDoconchainApiSignature("test-secret", "user@example.com")
		expect(sig).toMatch(/^[a-f0-9]{64}$/)
		expect(generateDoconchainApiSignature("test-secret", "user@example.com")).toBe(sig)
	})

	it("trims the email before hashing", () => {
		expect(generateDoconchainApiSignature("secret", "  a@b.com  ")).toBe(
			generateDoconchainApiSignature("secret", "a@b.com")
		)
	})

	it("changes when email or secret changes", () => {
		const base = generateDoconchainApiSignature("secret", "a@b.com")
		expect(generateDoconchainApiSignature("secret", "other@b.com")).not.toBe(base)
		expect(generateDoconchainApiSignature("other-secret", "a@b.com")).not.toBe(base)
	})
})

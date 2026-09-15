import {
	decryptEnvelopeString,
	encryptEnvelopeString,
	isEnvelopeEncrypted,
	isValidEnvelopeEncryptionKey,
	maskSecretLast4,
} from "./envelope-encryption"

const KEY = "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
const OTHER_KEY = "base64:AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE="

describe("envelope-encryption", () => {
	it("encrypts and decrypts without storing plaintext", () => {
		const encrypted = encryptEnvelopeString("secret-value-1234", KEY)

		expect(encrypted).toMatch(/^qlegal:v1:aes-256-gcm:/)
		expect(encrypted).not.toContain("secret-value-1234")
		expect(isEnvelopeEncrypted(encrypted)).toBe(true)
		expect(decryptEnvelopeString(encrypted, KEY)).toBe("secret-value-1234")
	})

	it("authenticates ciphertext with the configured key", () => {
		const encrypted = encryptEnvelopeString("secret-value-1234", KEY)

		expect(() => decryptEnvelopeString(encrypted, OTHER_KEY)).toThrow()
	})

	it("validates 32-byte key material", () => {
		expect(isValidEnvelopeEncryptionKey(KEY)).toBe(true)
		expect(isValidEnvelopeEncryptionKey("too-short")).toBe(false)
	})

	it("masks secrets to the last four characters only", () => {
		expect(maskSecretLast4("secret-value-1234")).toBe("...1234")
		expect(maskSecretLast4("")).toBeNull()
	})
})

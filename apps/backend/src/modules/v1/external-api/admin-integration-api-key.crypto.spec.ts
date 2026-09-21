import {
	generateIntegrationApiKeyPlaintext,
	hashIntegrationApiKey,
	integrationApiKeyPrefix,
} from "./lib/integration-api-key"

describe("admin integration API key crypto contract", () => {
	it("never stores plaintext — hash and prefix only", () => {
		const plaintext = generateIntegrationApiKeyPlaintext()
		const stored = {
			keyPrefix: integrationApiKeyPrefix(plaintext),
			keyHash: hashIntegrationApiKey(plaintext),
		}
		expect(stored.keyHash).not.toContain(plaintext)
		expect(plaintext.startsWith(stored.keyPrefix)).toBe(true)
		expect(JSON.stringify(stored)).not.toContain(plaintext.slice(16))
	})
})

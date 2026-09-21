import {
	generateIntegrationApiKeyPlaintext,
	hashIntegrationApiKey,
	INTEGRATION_API_KEY_PREFIX,
	integrationApiKeyPrefix,
	integrationApiKeysEqual,
	readIntegrationApiKeyFromHeaders,
} from "./integration-api-key"

describe("integration-api-key helpers", () => {
	it("generates qleg_live_ keys", () => {
		const key = generateIntegrationApiKeyPlaintext()
		expect(key.startsWith(INTEGRATION_API_KEY_PREFIX)).toBe(true)
		expect(key.length).toBeGreaterThan(INTEGRATION_API_KEY_PREFIX.length + 20)
	})

	it("hashes deterministically and prefixes for storage hints", () => {
		const key = "qleg_live_testsecretvalue1234567890"
		expect(hashIntegrationApiKey(key)).toBe(hashIntegrationApiKey(key))
		expect(hashIntegrationApiKey(key)).not.toBe(key)
		expect(integrationApiKeyPrefix(key)).toBe(key.slice(0, 16))
	})

	it("compares strings in constant time", () => {
		expect(integrationApiKeysEqual("abc", "abc")).toBe(true)
		expect(integrationApiKeysEqual("abc", "abd")).toBe(false)
		expect(integrationApiKeysEqual("abc", "abcd")).toBe(false)
	})

	it("reads Bearer and X-Api-Key headers", () => {
		expect(
			readIntegrationApiKeyFromHeaders({ authorization: "Bearer qleg_live_abc" })
		).toBe("qleg_live_abc")
		expect(readIntegrationApiKeyFromHeaders({ "x-api-key": "qleg_live_xyz" })).toBe(
			"qleg_live_xyz"
		)
		expect(readIntegrationApiKeyFromHeaders({ "x-api-key": "  keyed  " })).toBe("keyed")
		expect(readIntegrationApiKeyFromHeaders({})).toBeNull()
	})
})

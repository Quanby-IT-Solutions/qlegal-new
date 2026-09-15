import { shouldRetryDoconchainGenerateTokenWithJson } from "./doconchain-generate-token-retry"

describe("shouldRetryDoconchainGenerateTokenWithJson", () => {
	it("retries only multipart format rejections", () => {
		expect(shouldRetryDoconchainGenerateTokenWithJson(400)).toBe(true)
		expect(shouldRetryDoconchainGenerateTokenWithJson(415)).toBe(true)
		expect(shouldRetryDoconchainGenerateTokenWithJson(422)).toBe(true)
	})

	it("does not retry Cloudflare/DocOnChain outages (avoids remint loop)", () => {
		expect(shouldRetryDoconchainGenerateTokenWithJson(500)).toBe(false)
		expect(shouldRetryDoconchainGenerateTokenWithJson(502)).toBe(false)
		expect(shouldRetryDoconchainGenerateTokenWithJson(503)).toBe(false)
		expect(shouldRetryDoconchainGenerateTokenWithJson(504)).toBe(false)
		expect(shouldRetryDoconchainGenerateTokenWithJson(401)).toBe(false)
		expect(shouldRetryDoconchainGenerateTokenWithJson(429)).toBe(false)
	})
})

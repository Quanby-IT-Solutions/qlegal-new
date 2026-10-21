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

	it("does not retry credential rejections that happen to be HTTP 400", () => {
		expect(
			shouldRetryDoconchainGenerateTokenWithJson(400, '{"message":"Api Client not found."}')
		).toBe(false)
		expect(
			shouldRetryDoconchainGenerateTokenWithJson(
				400,
				'{"message":"E_UNAUTHORIZED_ACCESS: Unauthorized access"}'
			)
		).toBe(false)
	})
})

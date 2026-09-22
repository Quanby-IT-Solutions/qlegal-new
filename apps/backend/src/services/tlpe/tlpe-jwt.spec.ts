import { resolveTlpeSigningAlgorithm, signTlpeJwt, verifyTlpeJwt } from "./tlpe-jwt"

const RSA_PUBLIC =
	"MFwwDQYJKoZIhvcNAQEBBQADSwAwSAJBAIRHI2ZSIieqxavc7DY1M0F55XrDI1mxUpCQfXezD59cobeB501MBNo9bGWe6p7toCeXdhBG7qynhVw94VuIyH0CAwEAAQ=="
const RSA_PRIVATE =
	"MIIBVAIBADANBgkqhkiG9w0BAQEFAASCAT4wggE6AgEAAkEAhEcjZlIiJ6rFq9zsNjUzQXnlesMjWbFSkJB9d7MPn1yht4HnTUwE2j1sZZ7qnu2gJ5d2EEburKeFXD3hW4jIfQIDAQABAkAg2dn8y2EYIN0+tXska0nzdOZ8+oGJAPTUWk4OsDWtCeHk++1+PYkazukp+BL1SNE6jcLeWJbXcVWSkfDANccxAiEA7btwnGO58TTSBVarkjah3TijhE9NEjIwXc0D/itO1ZcCIQCOcT+/ZXcIoXSmxvTnVAp6t5qVRHnv2wlqUEGS4BidCwIgJSYSLc4Do2aOnxjxDJMO7iPIoYdG0t4W4sGDqzcXRZcCIQCJchG3F6sictjizPwn81ohS+Unv2mB3nNZWJPNq9tUPQIgHgK5/9A7+pR85HoO3cCWDW43CUj9cPZMpHjBc5iO1o0="

describe("tlpe-jwt", () => {
	const previousAlg = process.env.TLPE_JWT_ALGORITHM

	afterEach(() => {
		if (previousAlg === undefined) delete process.env.TLPE_JWT_ALGORITHM
		else process.env.TLPE_JWT_ALGORITHM = previousAlg
	})

	it("uses HS256 for plain string secrets", () => {
		delete process.env.TLPE_JWT_ALGORITHM
		expect(resolveTlpeSigningAlgorithm("plain-hmac-secret")).toBe("HS256")
		const token = signTlpeJwt({ foo: "bar" }, "plain-hmac-secret")
		const decoded = verifyTlpeJwt<{ foo: string }>(token, "plain-hmac-secret")
		expect(decoded?.foo).toBe("bar")
	})

	it("defaults to HS256 for PKCS#8-shaped secrets on live API (AltPayNet merchant verify)", () => {
		delete process.env.TLPE_JWT_ALGORITHM
		expect(resolveTlpeSigningAlgorithm(RSA_PRIVATE, "https://api.tlpe.io")).toBe("HS256")
	})

	it("can force RS256 via TLPE_JWT_ALGORITHM and verify with authorization public key", () => {
		process.env.TLPE_JWT_ALGORITHM = "RS256"
		expect(resolveTlpeSigningAlgorithm(RSA_PRIVATE, "https://api.tlpe.io")).toBe("RS256")
		const token = signTlpeJwt({ data: { payment: { amount: "100" } } }, RSA_PRIVATE, {
			algorithm: "RS256",
		})
		const decoded = verifyTlpeJwt<{ data: { payment: { amount: string } } }>(
			token,
			RSA_PRIVATE,
			RSA_PUBLIC
		)
		expect(decoded?.data.payment.amount).toBe("100")
	})

	it("uses HS256 on test-api even when secret is RSA-shaped", () => {
		delete process.env.TLPE_JWT_ALGORITHM
		expect(resolveTlpeSigningAlgorithm(RSA_PRIVATE, "https://test-api.tlpe.io")).toBe("HS256")
	})
})

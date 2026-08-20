import { resolveTlpeSigningAlgorithm, signTlpeJwt, verifyTlpeJwt } from "./tlpe-jwt"

const RSA_PRIVATE =
	"MIIBVAIBADANBgkqhkiG9w0BAQEFAASCAT4wggE6AgEAAkEAhEcjZlIiJ6rFq9zsNjUzQXnlesMjWbFSkJB9d7MPn1yht4HnTUwE2j1sZZ7qnu2gJ5d2EEburKeFXD3hW4jIfQIDAQABAkAg2dn8y2EYIN0+tXska0nzdOZ8+oGJAPTUWk4OsDWtCeHk++1+PYkazukp+BL1SNE6jcLeWJbXcVWSkfDANccxAiEA7btwnGO58TTSBVarkjah3TijhE9NEjIwXc0D/itO1ZcCIQCOcT+/ZXcIoXSmxvTnVAp6t5qVRHnv2wlqUEGS4BidCwIgJSYSLc4Do2aOnxjxDJMO7iPIoYdG0t4W4sGDqzcXRZcCIQCJchG3F6sictjizPwn81ohS+Unv2mB3nNZWJPNq9tUPQIgHgK5/9A7+pR85HoO3cCWDW43CUj9cPZMpHjBc5iO1o0="

describe("tlpe-jwt", () => {
	it("uses HS256 for plain string secrets", () => {
		expect(resolveTlpeSigningAlgorithm("plain-hmac-secret")).toBe("HS256")
		const token = signTlpeJwt({ foo: "bar" }, "plain-hmac-secret")
		const decoded = verifyTlpeJwt<{ foo: string }>(token, "plain-hmac-secret")
		expect(decoded?.foo).toBe("bar")
	})

	it("uses HS256 on live API even when secret is RSA-shaped (AltPayNet checkout signing)", () => {
		expect(resolveTlpeSigningAlgorithm(RSA_PRIVATE, "https://api.tlpe.io")).toBe("HS256")
		const token = signTlpeJwt({ data: { payment: { amount: "100" } } }, RSA_PRIVATE, {
			algorithm: resolveTlpeSigningAlgorithm(RSA_PRIVATE, "https://api.tlpe.io"),
		})
		const decoded = verifyTlpeJwt<{ data: { payment: { amount: string } } }>(token, RSA_PRIVATE)
		expect(decoded?.data.payment.amount).toBe("100")
	})

	it("uses HS256 on test-api when secret is RSA-shaped", () => {
		expect(resolveTlpeSigningAlgorithm(RSA_PRIVATE, "https://test-api.tlpe.io")).toBe("HS256")
	})
})

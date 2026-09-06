import { parseDoconchainIframeTokens } from "./doconchain-iframe-tokens"

describe("parseDoconchainIframeTokens", () => {
	it("parses iframe_token and xt from a standard query string", () => {
		const out = parseDoconchainIframeTokens(
			"https://stg-app.doconchain.com/embed/signature?iframe_token=abc123&xt=xyz789&email=a%40b.com"
		)
		expect(out).toEqual({ iframeToken: "abc123", xt: "xyz789" })
	})

	it("accepts camelCase / alternate token names", () => {
		expect(
			parseDoconchainIframeTokens("https://example.com/x?iframeToken=tok&x_token=xt1")
		).toEqual({ iframeToken: "tok", xt: "xt1" })
	})

	it("returns nulls when tokens are missing", () => {
		expect(parseDoconchainIframeTokens("https://example.com/x?email=a@b.com")).toEqual({
			iframeToken: null,
			xt: null,
		})
	})
})

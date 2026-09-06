import { parseDoconchainIframeTokens } from "./doconchain-iframe-tokens"
import {
	absolutizeDoconchainRedirect,
	isDoconchainIframeShortLink,
	resolveDoconchainIframeMintResult,
	stripDoconchainIframeQuery,
	withDoconchainIframeUserUuid,
} from "./doconchain-iframe-mint"

describe("resolveDoconchainIframeMintResult", () => {
	it("reads tokens from the mint JSON when the link is a short path", () => {
		const out = resolveDoconchainIframeMintResult("https://stg-app.doconchain.com/6KmmMdoV", {
			message: {
				link: "https://stg-app.doconchain.com/6KmmMdoV",
				iframe_token: "TOK123",
				xt: "XT456",
				uuid: "user-uuid-789",
			},
		})
		expect(out.iframeToken).toBe("TOK123")
		expect(out.xt).toBe("XT456")
		expect(out.userUuid).toBe("user-uuid-789")
		expect(out.iframeUrl).toContain("iframe_token=TOK123")
		expect(out.iframeUrl).toContain("xt=XT456")
		expect(out.iframeUrl).toContain("uuid=user-uuid-789")
	})

	it("prefers tokens already on the URL", () => {
		const out = resolveDoconchainIframeMintResult(
			"https://stg-app.doconchain.com/x?iframe_token=A&xt=B",
			{ iframe_token: "ignored", xt: "ignored" }
		)
		expect(out.iframeToken).toBe("A")
		expect(out.xt).toBe("B")
		expect(parseDoconchainIframeTokens(out.iframeUrl)).toEqual({ iframeToken: "A", xt: "B" })
	})

	it("withDoconchainIframeUserUuid sets uuid query when missing", () => {
		const base = resolveDoconchainIframeMintResult(
			"https://stg-app.doconchain.com/x?iframe_token=A&xt=B",
			{}
		)
		const out = withDoconchainIframeUserUuid(base, "abc-user-uuid")
		expect(out.userUuid).toBe("abc-user-uuid")
		expect(out.iframeUrl).toContain("uuid=abc-user-uuid")
	})

	it("detects opaque short links and strips query for expansion", () => {
		expect(isDoconchainIframeShortLink("https://stg-app.doconchain.com/KH3ImiBk")).toBe(true)
		expect(
			isDoconchainIframeShortLink(
				"https://stg-app.doconchain.com/sign?iframe_token=A&xt=B"
			)
		).toBe(false)
		expect(stripDoconchainIframeQuery("https://stg-app.doconchain.com/KH3ImiBk?uuid=x")).toBe(
			"https://stg-app.doconchain.com/KH3ImiBk"
		)
		expect(absolutizeDoconchainRedirect("https://stg-app.doconchain.com/a", "/b?iframe_token=1")).toBe(
			"https://stg-app.doconchain.com/b?iframe_token=1"
		)
	})
})

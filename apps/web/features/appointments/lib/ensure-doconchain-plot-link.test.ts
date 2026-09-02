import { describe, expect, it } from "vitest"

import { ensureDoconchainPlotLinkForOpen } from "./ensure-doconchain-plot-link"

const goldEditDraftUrl =
	"https://sb-app.doconchain.com/20Lm58e1A3Dakgr?page=1&user_type=ENTERPRISE_API&email=christianmontesor%40gmail.com&signer_role=Signer&api=true"

describe("ensureDoconchainPlotLinkForOpen", () => {
	it("opens short edit-draft links as-is for browser redirect", () => {
		const short = "https://link.doconchain.com/V43fF7KG"
		expect(ensureDoconchainPlotLinkForOpen(short)).toBe(short)
	})

	it("opens expanded edit-draft URLs as-is", () => {
		expect(ensureDoconchainPlotLinkForOpen(goldEditDraftUrl)).toBe(goldEditDraftUrl)
	})

	it("rejects empty and non-URL values", () => {
		expect(() => ensureDoconchainPlotLinkForOpen("")).toThrow(/empty/i)
		expect(() => ensureDoconchainPlotLinkForOpen("not-a-url")).toThrow(/not a URL/i)
	})

	it("passes DocuSign embedded URLs through", () => {
		const ds = "https://demo.docusign.net/Signing/MTRedeem/v1?code=abc"
		expect(ensureDoconchainPlotLinkForOpen(ds)).toBe(ds)
	})
})

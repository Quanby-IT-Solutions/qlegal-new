import { describe, expect, it } from "vitest"

import { ensureDoconchainPlotLinkForOpen } from "./ensure-doconchain-plot-link"

const goldEditDraftUrl =
	"https://sb-app.doconchain.com/20Lm58e1A3Dakgr?page=1&user_type=ENTERPRISE_API&email=christianmontesor%40gmail.com&signer_role=Signer&api=true"

describe("ensureDoconchainPlotLinkForOpen", () => {
	it("opens backend-prepared edit-draft URLs as-is", () => {
		expect(ensureDoconchainPlotLinkForOpen(goldEditDraftUrl)).toBe(goldEditDraftUrl)
	})

	it("rejects short DocOnChain links", () => {
		expect(() => ensureDoconchainPlotLinkForOpen("https://link.doconchain.com/V43fF7KG")).toThrow(
			/short link/i
		)
	})

	it("rejects empty and non-URL values", () => {
		expect(() => ensureDoconchainPlotLinkForOpen("")).toThrow(/empty/i)
		expect(() => ensureDoconchainPlotLinkForOpen("not-a-url")).toThrow(/not a URL/i)
	})

	it("passes DocuSign embedded URLs through", () => {
		const ds = "https://demo.docusign.net/Signing/MTRedeem/v1?code=abc"
		expect(ensureDoconchainPlotLinkForOpen(ds)).toBe(ds)
	})

	it("passes canonical and legacy DocuSign return routes through", () => {
		const canonical = "/ien-session/docusign-return?event=signing_complete"
		const legacy = "/quicksign/docusign-return?event=signing_complete"

		expect(ensureDoconchainPlotLinkForOpen(canonical)).toBe(canonical)
		expect(ensureDoconchainPlotLinkForOpen(legacy)).toBe(legacy)
	})
})

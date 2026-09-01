import { describe, expect, it } from "vitest"

import { ensureDoconchainPlotLinkForOpen } from "./ensure-doconchain-plot-link"

describe("ensureDoconchainPlotLinkForOpen", () => {
	it("returns short DocOnChain links as-is", () => {
		const short = "https://link.doconchain.com/EUorn0eV"
		expect(ensureDoconchainPlotLinkForOpen(short)).toBe(short)
	})

	it("returns expanded ENTERPRISE_API plot URLs as-is", () => {
		const gold =
			"https://stg-app.doconchain.com/O9YBBdPZx9ahKpL?page=1&user_type=ENTERPRISE_API&email=christianmontesor%40gmail.com&signer_role=Signer&api=true"
		expect(ensureDoconchainPlotLinkForOpen(gold)).toBe(gold)
	})

	it("returns token-bearing DocOnChain URLs as-is (no strip/inject)", () => {
		const link =
			"https://stg-app.doconchain.com/SKh8em693rz7Y3I?token=abc&api_token=xyz&page=1&user_type=ENTERPRISE_API&email=mavis%40example.com&signer_role=Signer&api=true"
		expect(ensureDoconchainPlotLinkForOpen(link)).toBe(link)
	})

	it("trims whitespace only", () => {
		const link = "https://link.doconchain.com/EUorn0eV"
		expect(ensureDoconchainPlotLinkForOpen(`  ${link}  `)).toBe(link)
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

import { describe, expect, it } from "vitest"

import { ensureDoconchainPlotLinkForOpen } from "./ensure-doconchain-plot-link"

describe("ensureDoconchainPlotLinkForOpen", () => {
	it("rejects short DocOnChain links", () => {
		const short = "https://link.doconchain.com/EUorn0eV"
		expect(() => ensureDoconchainPlotLinkForOpen(short)).toThrow(/short link/i)
	})

	it("normalizes prelive sb-app signer-shell URLs before open", () => {
		const raw =
			"https://sb-app.doconchain.com/DqoKQ1p6GRj2xKH?token=MP4Q2J81C0&api_token=Y210amh3NDU1MDAxeWdhNW83cW1kZWk0dQ&page=1&email=iceiceicebell%40gmail.com&signer_role=Signer&api=true"
		const opened = ensureDoconchainPlotLinkForOpen(raw)
		expect(opened).toContain("user_type=ENTERPRISE_API")
		expect(opened).toContain("rm=true")
		expect(opened).not.toContain("token=")
		expect(opened).not.toContain("api_token=")
	})

	it("opens path-session ENTERPRISE_API plot URLs without query tokens", () => {
		const gold =
			"https://stg-app.doconchain.com/O9YBBdPZx9ahKpL?page=1&user_type=ENTERPRISE_API&email=christianmontesor%40gmail.com&signer_role=Signer&api=true"
		const opened = ensureDoconchainPlotLinkForOpen(gold)
		expect(opened).toContain("rm=true")
		expect(opened).not.toContain("token=")
	})

	it("rejects token-only signer shells without a path session slug", () => {
		const signerShell =
			"https://stg-app.doconchain.com/?token=MR3GH0DW56&api_token=xyz&page=1&email=mavis%40example.com&signer_role=Signer&api=true"
		expect(() => ensureDoconchainPlotLinkForOpen(signerShell)).toThrow(/ENTERPRISE_API/i)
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

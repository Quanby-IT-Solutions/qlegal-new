import { describe, expect, it } from "vitest"

import { ensureDoconchainPlotLinkForOpen } from "./ensure-doconchain-plot-link"

const goldEditDraftUrl =
	"https://sb-app.doconchain.com/20Lm58e1A3Dakgr?page=1&user_type=ENTERPRISE_API&email=christianmontesor%40gmail.com&signer_role=Signer&api=true"

describe("ensureDoconchainPlotLinkForOpen", () => {
	it("adds api=true once to a short link that is missing it", () => {
		const short = "https://link.doconchain.com/V43fF7KG"
		const out = ensureDoconchainPlotLinkForOpen(short)
		const params = new URL(out).searchParams
		expect(out.startsWith("https://link.doconchain.com/V43fF7KG")).toBe(true)
		expect(params.get("api")).toBe("true")
		expect(params.getAll("api")).toEqual(["true"])
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
		expect(params.get("rm")).toBe("true")
	})

	it("does not duplicate api=true on a short link that already has it", () => {
		const short =
			"https://link.doconchain.com/V43fF7KG?api=true&page=1&user_type=ENTERPRISE_API&rm=true"
		const out = ensureDoconchainPlotLinkForOpen(short)
		expect(new URL(out).searchParams.getAll("api")).toEqual(["true"])
	})

	it("adds api=true once to a long URL that is missing it", () => {
		const missing =
			"https://app.doconchain.com/WhUn8cM2EZeDQGE?page=1&user_type=ENTERPRISE_API&email=christianenp%40yopmail.com&signer_role=Signer"
		const out = ensureDoconchainPlotLinkForOpen(missing)
		const params = new URL(out).searchParams
		expect(params.get("api")).toBe("true")
		expect(params.getAll("api")).toEqual(["true"])
		expect(params.get("rm")).toBe("true")
	})

	it("normalizes expanded edit-draft URLs with rm=true without duplicating api=true", () => {
		const out = ensureDoconchainPlotLinkForOpen(goldEditDraftUrl)
		expect(new URL(out).searchParams.get("rm")).toBe("true")
		expect(new URL(out).searchParams.get("api")).toBe("true")
		expect(new URL(out).searchParams.get("user_type")).toBe("ENTERPRISE_API")
	})

	it("normalizes token shell URLs into ENTERPRISE_API workspace", () => {
		const shell =
			"https://sb-app.doconchain.com/UsUsEKnj8EzCVAF?token=abc&api_token=xyz&page=1&email=enp%40example.com&signer_role=Signer"
		const out = ensureDoconchainPlotLinkForOpen(shell)
		const params = new URL(out).searchParams
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
		expect(params.get("api")).toBe("true")
		expect(params.get("rm")).toBe("true")
		expect(params.has("token")).toBe(true)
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

import { describe, expect, it } from "vitest"

import {
	ensureDoconchainPlotLinkForOpen,
	extractMintedDoconchainProjectUuid,
	openedDoconchainPlotLinkMatchesProject,
} from "./ensure-doconchain-plot-link"

const goldEditDraftUrl =
	"https://sb-app.doconchain.com/20Lm58e1A3Dakgr?page=1&user_type=ENTERPRISE_API&email=christianmontesor%40gmail.com&signer_role=Signer&api=true"

describe("ensureDoconchainPlotLinkForOpen", () => {
	it("FIX-120523 refuses to open an unexpanded short plot link", () => {
		const short = "https://link.doconchain.com/V43fF7KG"
		expect(() => ensureDoconchainPlotLinkForOpen(short)).toThrow(/short redirect/i)
	})

	it("FIX-120523 does not confirm plot when the opened URL is a different project", () => {
		const opened =
			"https://app.doconchain.com/Fj52folJYE2Pjjm?page=1&user_type=ENTERPRISE_API&email=enp%40example.com&signer_role=Signer&api=true&rm=true"
		expect(openedDoconchainPlotLinkMatchesProject(opened, "fzCLHrGVlfkTcCE")).toBe(false)
		expect(openedDoconchainPlotLinkMatchesProject(opened, "Fj52folJYE2Pjjm")).toBe(true)
		expect(
			openedDoconchainPlotLinkMatchesProject("https://link.doconchain.com/V43fF7KG", "Fj52folJYE2Pjjm")
		).toBe(false)
		expect(
			openedDoconchainPlotLinkMatchesProject(
				"https://demo.docusign.net/Signing/MTRedeem/v1?code=abc",
				"fzCLHrGVlfkTcCE"
			)
		).toBe(true)
		expect(extractMintedDoconchainProjectUuid({ plotLink: opened, projectUuid: "fzCLHrGVlfkTcCE" })).toBe(
			"fzCLHrGVlfkTcCE"
		)
	})

	it("normalizes expanded edit-draft URLs with rm=true", () => {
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

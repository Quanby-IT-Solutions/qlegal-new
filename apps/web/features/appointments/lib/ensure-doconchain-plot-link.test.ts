import { describe, expect, it } from "vitest"

import { ensureDoconchainPlotLinkForOpen } from "./ensure-doconchain-plot-link"

describe("ensureDoconchainPlotLinkForOpen", () => {
	it("accepts path-session ENTERPRISE_API plot URLs and injects rm=true", () => {
		const gold =
			"https://stg-app.doconchain.com/O9YBBdPZx9ahKpL?page=1&user_type=ENTERPRISE_API&email=christianmontesor%40gmail.com&signer_role=Signer&api=true"
		const opened = ensureDoconchainPlotLinkForOpen(gold)
		const params = new URL(opened).searchParams
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
		expect(params.get("api")).toBe("true")
		expect(params.get("rm")).toBe("true")
		expect(params.get("signer_role")).toBe("Signer")
	})

	it("rejects signer-shell URLs missing user_type=ENTERPRISE_API", () => {
		const signerShell =
			"https://stg-app.doconchain.com/ljWPcvSBZCwzytZ?token=MR3GH0DW56&api_token=xyz&page=1&email=jaduya678%40gmail.com&signer_role=Signer&api=true"
		expect(() => ensureDoconchainPlotLinkForOpen(signerShell)).toThrow(/ENTERPRISE_API/i)
	})

	it("forces ENTERPRISE_API path-session URLs and strips query tokens before open", () => {
		const link =
			"https://stg-app.doconchain.com/SKh8em693rz7Y3I?token=abc&api_token=xyz&page=1&user_type=ENTERPRISE_API&email=mavis%40example.com&signer_role=Signer&api=true"
		const opened = ensureDoconchainPlotLinkForOpen(link)
		const params = new URL(opened).searchParams
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
		expect(params.get("rm")).toBe("true")
		expect(params.get("api")).toBe("true")
		expect(params.has("token")).toBe(false)
		expect(params.has("api_token")).toBe(false)
	})

	it("rejects the token-only Create Project shell URL from staging", () => {
		const bad =
			"https://stg-app.doconchain.com/ZelueN0Wuh9gpNg?token=3XAQ3635UN&api_token=xyz&page=1&email=christianmontesor%40gmail.com&signer_role=Signer&api=true"
		expect(() => ensureDoconchainPlotLinkForOpen(bad)).toThrow(/ENTERPRISE_API/i)
	})

	it("rejects short DocOnChain links", () => {
		expect(() => ensureDoconchainPlotLinkForOpen("https://link.doconchain.com/abc123")).toThrow(
			/short link/i
		)
	})
})

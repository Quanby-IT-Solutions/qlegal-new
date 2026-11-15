import { describe, expect, it } from "vitest"

import {
	doconchainPlotWorkspaceUrlHasEmbeddedParams,
	isDoconchainShortPlotLink,
	normalizeDoconchainPlotWorkspaceUrl,
} from "./doconchain-plot-workspace-url"

const longWithoutApi =
	"https://app.doconchain.com/WhUn8cM2EZeDQGE?page=1&user_type=ENTERPRISE_API&email=christianenp%40yopmail.com&signer_role=Signer"
const longWithApi =
	"https://app.doconchain.com/Pp0WxdINxuUodHT?page=1&user_type=ENTERPRISE_API&email=christianenp%40yopmail.com&signer_role=Signer&api=true"
const shortWithoutApi = "https://link.doconchain.com/V43fF7KG"
const shortWithApi = "https://link.doconchain.com/V43fF7KG?api=true&page=1&user_type=ENTERPRISE_API&rm=true"

function workspaceParams(link: string) {
	const params = new URL(link).searchParams
	return {
		api: params.get("api"),
		userType: params.get("user_type"),
		rm: params.get("rm"),
		page: params.get("page"),
		apiCount: params.getAll("api"),
	}
}

describe("normalizeDoconchainPlotWorkspaceUrl", () => {
	it("adds api=true once to a long DocOnChain URL that is missing it", () => {
		const out = normalizeDoconchainPlotWorkspaceUrl(longWithoutApi)
		expect(workspaceParams(out)).toEqual({
			api: "true",
			userType: "ENTERPRISE_API",
			rm: "true",
			page: "1",
			apiCount: ["true"],
		})
		expect(doconchainPlotWorkspaceUrlHasEmbeddedParams(out)).toBe(true)
	})

	it("does not duplicate api=true on a long URL that already has it", () => {
		const out = normalizeDoconchainPlotWorkspaceUrl(longWithApi)
		expect(workspaceParams(out).apiCount).toEqual(["true"])
		expect(workspaceParams(out).api).toBe("true")
		expect(workspaceParams(out).rm).toBe("true")
		expect(new URL(out).searchParams.get("signer_role")).toBe("Signer")
	})

	it("appends embedded plotter params to a short link.doconchain.com URL", () => {
		expect(isDoconchainShortPlotLink(shortWithoutApi)).toBe(true)
		const out = normalizeDoconchainPlotWorkspaceUrl(shortWithoutApi)
		expect(isDoconchainShortPlotLink(out)).toBe(true)
		expect(workspaceParams(out)).toEqual({
			api: "true",
			userType: "ENTERPRISE_API",
			rm: "true",
			page: "1",
			apiCount: ["true"],
		})
	})

	it("does not duplicate api=true on a short URL that already has it", () => {
		const out = normalizeDoconchainPlotWorkspaceUrl(shortWithApi)
		expect(isDoconchainShortPlotLink(out)).toBe(true)
		expect(workspaceParams(out).apiCount).toEqual(["true"])
		expect(doconchainPlotWorkspaceUrlHasEmbeddedParams(out)).toBe(true)
	})
})

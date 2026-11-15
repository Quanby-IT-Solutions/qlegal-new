import { describe, expect, it, vi } from "vitest"

import {
	applyGuardedPlotLinkToPendingTab,
	closeOpenPlotterWindow,
	guardDoconchainPlotLinkForOpen,
	isPlotterWindowOpen,
} from "./guard-doconchain-plot-open"

const shortMissingParams = "https://link.doconchain.com/V43fF7KG"
const longMissingApi =
	"https://app.doconchain.com/WhUn8cM2EZeDQGE?page=1&user_type=ENTERPRISE_API&email=christianenp%40yopmail.com&signer_role=Signer"
const goldEditDraftUrl =
	"https://sb-app.doconchain.com/20Lm58e1A3Dakgr?page=1&user_type=ENTERPRISE_API&email=christianmontesor%40gmail.com&signer_role=Signer&api=true"

function fakeWindow(closed = false): Window {
	return { closed } as Window
}

describe("guardDoconchainPlotLinkForOpen", () => {
	it("adds missing embedded params to a short DocOnChain link", () => {
		const result = guardDoconchainPlotLinkForOpen(shortMissingParams)
		expect(result.ok).toBe(true)
		if (!result.ok) return
		const params = new URL(result.url).searchParams
		expect(params.get("api")).toBe("true")
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
		expect(params.get("rm")).toBe("true")
	})

	it("adds missing api=true to a long DocOnChain workspace URL", () => {
		const result = guardDoconchainPlotLinkForOpen(longMissingApi)
		expect(result.ok).toBe(true)
		if (!result.ok) return
		const params = new URL(result.url).searchParams
		expect(params.get("api")).toBe("true")
		expect(params.get("rm")).toBe("true")
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
	})

	it("keeps an already-valid workspace URL", () => {
		const already =
			"https://link.doconchain.com/V43fF7KG?api=true&page=1&user_type=ENTERPRISE_API&rm=true"
		const result = guardDoconchainPlotLinkForOpen(already)
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(new URL(result.url).searchParams.getAll("api")).toEqual(["true"])
	})

	it("adds rm=true to an expanded edit-draft URL without duplicating api=true", () => {
		const result = guardDoconchainPlotLinkForOpen(goldEditDraftUrl)
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(new URL(result.url).searchParams.get("rm")).toBe("true")
		expect(new URL(result.url).searchParams.get("api")).toBe("true")
	})

	it("rejects empty, blank, and non-URL values", () => {
		expect(guardDoconchainPlotLinkForOpen("")).toEqual({ ok: false })
		expect(guardDoconchainPlotLinkForOpen("   ")).toEqual({ ok: false })
		expect(guardDoconchainPlotLinkForOpen(null)).toEqual({ ok: false })
		expect(guardDoconchainPlotLinkForOpen(undefined)).toEqual({ ok: false })
		expect(guardDoconchainPlotLinkForOpen("not-a-url")).toEqual({ ok: false })
	})

	it("rejects a non-DocOnChain URL even when embedded params are present", () => {
		const spoof =
			"https://example.com/plot?api=true&user_type=ENTERPRISE_API&rm=true"
		expect(guardDoconchainPlotLinkForOpen(spoof)).toEqual({ ok: false })
	})

	it("passes DocuSign embedded URLs through", () => {
		const ds = "https://demo.docusign.net/Signing/MTRedeem/v1?code=abc"
		expect(guardDoconchainPlotLinkForOpen(ds)).toEqual({ ok: true, url: ds })
	})
})

describe("applyGuardedPlotLinkToPendingTab", () => {
	it("navigates the pre-opened tab when the link is valid", () => {
		const tab = fakeWindow()
		const navigate = vi.fn()
		const close = vi.fn()
		const result = applyGuardedPlotLinkToPendingTab(tab, shortMissingParams, {
			navigate,
			close,
		})
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(navigate).toHaveBeenCalledOnce()
		expect(navigate).toHaveBeenCalledWith(tab, result.url)
		expect(close).not.toHaveBeenCalled()
		expect(new URL(result.url).searchParams.get("api")).toBe("true")
	})

	it("closes the pre-opened window immediately when the link is invalid", () => {
		const tab = fakeWindow()
		const navigate = vi.fn()
		const close = vi.fn()
		const result = applyGuardedPlotLinkToPendingTab(tab, "not-a-url", {
			navigate,
			close,
		})
		expect(result).toEqual({ ok: false })
		expect(navigate).not.toHaveBeenCalled()
		expect(close).toHaveBeenCalledOnce()
		expect(close).toHaveBeenCalledWith(tab)
	})
})

describe("plotter window helpers", () => {
	it("reports whether a tracked plotter window is still open", () => {
		expect(isPlotterWindowOpen(null)).toBe(false)
		expect(isPlotterWindowOpen(undefined)).toBe(false)
		expect(isPlotterWindowOpen(fakeWindow(false))).toBe(true)
		expect(isPlotterWindowOpen(fakeWindow(true))).toBe(false)
	})

	it("closes a tracked plotter window when one is present", () => {
		const close = vi.fn()
		const win = fakeWindow()
		closeOpenPlotterWindow(win, close)
		expect(close).toHaveBeenCalledWith(win)
		close.mockClear()
		closeOpenPlotterWindow(null, close)
		expect(close).not.toHaveBeenCalled()
	})
})

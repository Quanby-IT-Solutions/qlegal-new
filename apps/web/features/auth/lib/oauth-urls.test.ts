import { describe, expect, it, vi } from "vitest"

import { getOAuthErrorUrl, safeOAuthReturnPath } from "./oauth-urls"

vi.mock("@/core/lib/utils", () => ({
	getAppUrl: () => "https://stg-qlegal.quanbyit.com",
}))

describe("safeOAuthReturnPath", () => {
	it("accepts same-origin relative paths", () => {
		expect(safeOAuthReturnPath("/accounting/signin")).toBe("/accounting/signin")
	})

	it("rejects open redirects", () => {
		expect(safeOAuthReturnPath("//evil.example")).toBeNull()
		expect(safeOAuthReturnPath("https://evil.example")).toBeNull()
		expect(safeOAuthReturnPath("accounting/signin")).toBeNull()
	})
})

describe("getOAuthErrorUrl", () => {
	it("embeds portal return paths for Better Auth error redirects", () => {
		expect(getOAuthErrorUrl({ returnTo: "/accounting/signin", next: "/accounting" })).toBe(
			"https://stg-qlegal.quanbyit.com/oauth/error?returnTo=%2Faccounting%2Fsignin&next=%2Faccounting"
		)
	})

	it("omits unsafe paths", () => {
		expect(getOAuthErrorUrl({ returnTo: "//evil.example" })).toBe(
			"https://stg-qlegal.quanbyit.com/oauth/error"
		)
	})
})

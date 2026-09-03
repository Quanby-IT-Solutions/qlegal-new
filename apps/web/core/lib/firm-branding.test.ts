import { describe, expect, it } from "vitest"

import { absoluteApiFileUrl, contrastForeground, firmThemeCssVars } from "@/core/lib/firm-branding"

describe("firmThemeCssVars", () => {
	it("maps primary and accent hex onto theme tokens", () => {
		const vars = firmThemeCssVars({
			primaryColor: "#123456",
			accentColor: "#FEDCBA",
		})
		expect(vars).toMatchObject({
			"--primary": "#123456",
			"--primary-foreground": "#ffffff",
			"--color-primary": "#123456",
			"--sidebar-primary": "#123456",
			"--ring": "#123456",
			"--secondary": "#FEDCBA",
			"--accent": "#FEDCBA",
			"--accent-foreground": "#0a0a0a",
			"--brand-royal": "#123456",
		})
	})

	it("returns null without a valid primary color", () => {
		expect(firmThemeCssVars({ primaryColor: null, accentColor: "#123456" })).toBeNull()
		expect(firmThemeCssVars({ primaryColor: "purple", accentColor: null })).toBeNull()
		expect(firmThemeCssVars(null)).toBeNull()
	})
})

describe("contrastForeground", () => {
	it("uses dark text on light backgrounds", () => {
		expect(contrastForeground("#FFFFFF")).toBe("#0a0a0a")
		expect(contrastForeground("#000000")).toBe("#ffffff")
	})
})

describe("absoluteApiFileUrl", () => {
	it("prefixes relative file paths with the API base", () => {
		expect(absoluteApiFileUrl("/v1/files/logo-1")).toBe("http://localhost:3201/api/v1/files/logo-1")
		expect(absoluteApiFileUrl("  ")).toBeNull()
	})
})

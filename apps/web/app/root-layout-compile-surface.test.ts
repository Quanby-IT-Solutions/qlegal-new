import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

const appDir = resolve(import.meta.dirname)
const webDir = resolve(appDir, "..")

describe("root layout compile surface", () => {
	it("keeps client providers behind a focused root boundary", () => {
		const layout = readFileSync(resolve(appDir, "layout.tsx"), "utf8")
		const rootClientProviders = readFileSync(
			resolve(webDir, "core/components/root-client-providers.tsx"),
			"utf8"
		)

		expect(layout).toContain("RootClientProviders")
		expect(layout).not.toContain("@/services/better-auth/context/auth-provider")
		expect(layout).not.toContain("@/services/tanstack-query/provider")
		expect(layout).not.toContain("@/features/navigation/context/navigation-layout-provider")
		expect(layout).not.toContain("@/core/context/theme-provider")
		expect(layout).not.toContain("@/core/components/ui/sonner")

		const providerOrder = [
			"AuthProvider",
			"QueryProvider",
			"NavigationLayoutProvider",
			"ThemeProvider",
		]
		const providerIndexes = providerOrder.map(provider =>
			rootClientProviders.indexOf(`<${provider}`)
		)

		expect(providerIndexes.every(index => index >= 0)).toBe(true)
		expect(providerIndexes).toEqual([...providerIndexes].sort((a, b) => a - b))
		expect(rootClientProviders).toContain("BreakpointIndicator")
		expect(rootClientProviders).toContain("LegacyBrowserBanner")
		expect(rootClientProviders).toContain("Toaster")
	})
})

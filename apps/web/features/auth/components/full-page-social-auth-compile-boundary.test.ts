import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

const componentSource = readFileSync(
	resolve(import.meta.dirname, "full-page-social-auth.tsx"),
	"utf8"
)

describe("full page social auth compile boundary", () => {
	it("does not expose development-only operator sign-in UI", () => {
		expect(componentSource).not.toContain("auth-dev-access-collapsible")
		expect(componentSource).not.toContain("AuthDevAccessCollapsible")
		expect(componentSource).not.toContain('env.NODE_ENV === "development"')
	})
})

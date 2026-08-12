import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

const componentSource = readFileSync(
	resolve(import.meta.dirname, "full-page-social-auth.tsx"),
	"utf8"
)

describe("full page social auth compile boundary", () => {
	it("lazy loads the development-only auth access UI", () => {
		expect(componentSource).toContain("dynamic(")
		expect(componentSource).toContain("auth-dev-access-collapsible")
		expect(componentSource).not.toContain(
			'import { AuthDevAccessCollapsible } from "@/features/auth/components/auth-dev-access-collapsible"'
		)
		expect(componentSource).toContain('env.NODE_ENV === "development"')
	})
})

import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const componentDir = path.join(process.cwd(), "features/dashboard/components")
const dashboardContentSource = readFileSync(
	path.join(componentDir, "dashboard-content.tsx"),
	"utf8"
)

describe("Dashboard content compile boundaries", () => {
	it("does not statically import ENP-only dashboard modules into the principal dashboard entry", () => {
		expect(dashboardContentSource).not.toContain(
			"@/features/dashboard/components/enp-dashboard-bento"
		)
		expect(dashboardContentSource).not.toContain(
			"@/features/dashboard/components/enp-certificate-view-modal"
		)
		expect(dashboardContentSource).not.toContain(
			"@/features/enp-commission-application/api/enp-commission-application.hooks"
		)
	})
})

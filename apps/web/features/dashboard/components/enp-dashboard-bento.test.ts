import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const componentDir = path.join(process.cwd(), "features/dashboard/components")
const enpBentoSource = readFileSync(path.join(componentDir, "enp-dashboard-bento.tsx"), "utf8")
const chartsSource = readFileSync(path.join(componentDir, "enp-activity-charts.tsx"), "utf8")
const enpDashboardContentSource = readFileSync(
	path.join(componentDir, "enp-dashboard-content.tsx"),
	"utf8"
)
const enpDashboardHomeSource = readFileSync(
	path.join(componentDir, "enp-dashboard-home.tsx"),
	"utf8"
)

describe("ENP dashboard responsive layout", () => {
	it("lets visual bento cards grow instead of clipping content in square cells", () => {
		// A floor, not an exact count: the guarantee is that tall tiles use a min-height rather
		// than a fixed aspect ratio, so adding another growing tile must not fail this.
		expect(enpBentoSource.match(/min-h-\[360px\]/g)?.length ?? 0).toBeGreaterThanOrEqual(3)
		expect(enpBentoSource).not.toContain("xl:aspect-[4/3]")
		expect(enpDashboardContentSource).toContain("<EnpDashboardHome")
		expect(enpDashboardContentSource).not.toContain("min-h-[320px] xl:aspect-[4/3]")
		expect(enpDashboardHomeSource).not.toContain("xl:aspect-[4/3]")
	})

	it("keeps top activity stat cards equal height while resizing", () => {
		expect(enpBentoSource).toContain("grid auto-rows-fr gap-4 sm:grid-cols-2 xl:grid-cols-4")
		expect(enpBentoSource.match(/fillHeight/g)?.length ?? 0).toBeGreaterThanOrEqual(7)
	})

	it("does not clip upcoming sessions or force document legend labels onto one truncated line", () => {
		expect(enpBentoSource).not.toContain("overflow-hidden")
		expect(chartsSource).not.toContain("truncate")
		expect(chartsSource).toContain("break-words")
	})
})

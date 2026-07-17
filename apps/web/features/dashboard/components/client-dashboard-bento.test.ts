import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const componentDir = path.join(process.cwd(), "features/dashboard/components")
const clientBentoSource = readFileSync(
	path.join(componentDir, "client-dashboard-bento.tsx"),
	"utf8"
)

describe("Client dashboard responsive layout", () => {
	it("does not wrap action item links in a linked tile", () => {
		expect(clientBentoSource).not.toContain(
			'fillHeight\n\t\t\t\t\t\tlabel="Action required"\n\t\t\t\t\t\ticon={Message01FreeIcons}\n\t\t\t\t\t\thref="/appointments"'
		)
	})

	it("lets the large overview cards grow instead of clipping content in square cells", () => {
		expect(clientBentoSource.match(/min-h-\[360px\]/g)).toHaveLength(3)
		expect(clientBentoSource).not.toContain("min-h-[250px] xl:aspect-[4/3]")
	})

	it("wraps visible identity and quick-action text instead of truncating it", () => {
		expect(clientBentoSource).not.toContain("block truncate text-sm font-semibold")
		expect(clientBentoSource).not.toContain("block truncate text-xs leading-relaxed")
		expect(clientBentoSource).not.toContain("text-muted-foreground truncate")
		expect(clientBentoSource).toContain("break-words")
	})
})

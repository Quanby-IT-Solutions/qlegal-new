import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

/**
 * T-005 contrast fixes G-1..G-4 and T-1 are class swaps in shared components. These read the
 * source so a later edit cannot quietly bring the failing colours back (the ratios themselves are
 * in the design's contrast report, computed from the tokens).
 */
const root = path.resolve(__dirname, "../../..")
const read = (file: string) => readFileSync(path.join(root, file), "utf8")

describe("approved contrast fixes", () => {
	const grid = read("features/consultation/components/consultation-schedule-grid.tsx")
	const card = read("features/consultation/components/consultation-lawyer-card.tsx")
	const disclaimer = read("features/consultation/components/consultation-disclaimer.tsx")
	const tabs = read("core/components/ui/tabs.tsx")

	it("G-1: Available / online text is emerald-700 with an emerald-300 dark twin", () => {
		expect(grid).toContain("text-emerald-700 dark:text-emerald-300")
		expect(grid).not.toContain("text-emerald-600")
		expect(card).toContain("text-emerald-700 dark:text-emerald-300")
		expect(card).not.toContain("text-emerald-600")
	})

	it("G-2: the active day uses full-strength primary-foreground text", () => {
		expect(grid).not.toContain("text-primary-foreground/85")
		expect(grid).not.toContain("text-primary-foreground/90")
	})

	it("G-3: an unselected time slot reads in the foreground colour", () => {
		expect(grid).toContain("bg-primary/8 text-foreground hover:bg-primary/15")
		expect(grid).not.toContain("bg-primary/8 text-primary hover:bg-primary/15")
	})

	it("G-4: the disclaimer checkbox border is yellow-700", () => {
		expect(disclaimer).toContain("border-yellow-700")
		// The focus ring keeps its own yellow-600; only the resting border changed.
		expect(disclaimer).not.toMatch(/(^|\s)border-yellow-600/)
		// Dark mode must keep the yellow fill — shared Checkbox uses dark:data-checked:bg-primary
		// (#eef1f6), which makes data-checked:text-white invisible without these overrides.
		expect(disclaimer).toContain("dark:data-checked:border-yellow-700")
		expect(disclaimer).toContain("dark:data-checked:bg-yellow-700")
		expect(disclaimer).toContain("dark:data-checked:text-white")
	})

	it("T-1: an inactive tab is muted-foreground in light mode too", () => {
		expect(tabs).not.toContain("text-foreground/60")
		expect(tabs).toContain("text-muted-foreground hover:text-foreground")
	})
})

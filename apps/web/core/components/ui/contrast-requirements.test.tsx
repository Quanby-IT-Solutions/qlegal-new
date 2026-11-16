import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Badge } from "./badge"
import { Button } from "./button"
import { Checkbox } from "./checkbox"

const here = path.dirname(fileURLToPath(import.meta.url))
const read = (relative: string) => readFileSync(path.join(here, relative), "utf8")

function channel(value: number) {
	const c = value / 255
	return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
function parseHex(hex: string): [number, number, number] {
	return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
}
function luminance(hex: string) {
	const [r, g, b] = parseHex(hex).map(channel) as [number, number, number]
	return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string) {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
	return (hi + 0.05) / (lo + 0.05)
}
/** color-mix(in srgb, <fg> p%, <base>) */
function mixHex(fg: string, base: string, p: number) {
	const f = parseHex(fg)
	const bs = parseHex(base)
	return `#${f
		.map((v, i) =>
			Math.round(v * p + bs[i]! * (1 - p))
				.toString(16)
				.padStart(2, "0")
		)
		.join("")}`
}

/** WCAG contrast fixes for the shared components (design spec 10.1, R-1 to R-9). */
describe("shared component contrast requirements", () => {
	it("R-2: the destructive Button uses a readable red text and the ring token for focus", () => {
		render(<Button variant="destructive">Delete</Button>)
		const cls = screen.getByRole("button", { name: "Delete" }).className
		expect(cls).toContain("text-red-700")
		expect(cls).toContain("dark:text-red-300")
		expect(cls).toContain("focus-visible:border-ring")
		expect(cls).toContain("focus-visible:ring-ring/50")
		expect(cls).toContain("dark:focus-visible:ring-ring/50")
		expect(cls).not.toMatch(/(^|\s)text-destructive(\s|$)/)
		expect(cls).not.toContain("focus-visible:ring-destructive")
		// The tinted backgrounds stay.
		expect(cls).toContain("bg-destructive/10")
		expect(cls).toContain("dark:bg-destructive/20")
	})

	it("the destructive Badge uses a readable red text (Needs refund / Rejected)", () => {
		render(<Badge variant="destructive">Needs refund</Badge>)
		const cls = screen.getByText("Needs refund").className
		// Class order is the formatter's business: compare tokens, not a string.
		const classes = cls.split(/\s+/)
		expect(classes).toContain("text-red-700")
		expect(classes).toContain("dark:text-red-300")
		expect(classes).not.toContain("text-destructive")
		expect(classes).toContain("bg-destructive/10")
		expect(classes).toContain("dark:bg-destructive/20")
	})

	it("R-8: every Checkbox has a visible unchecked border (muted-foreground), checked state unchanged", () => {
		render(<Checkbox aria-label="Auto-continue" />)
		const cls = screen.getByRole("checkbox", { name: "Auto-continue" }).className
		expect(cls).toContain("border-muted-foreground")
		expect(cls).not.toMatch(/(^|\s)border-input(\s|$)/)
		expect(cls).toContain("data-checked:border-primary")
		expect(cls).toContain("data-checked:bg-primary")
	})

	it("R-4: destructive dropdown items use red-700 (light) and red-300 (dark) in every state", () => {
		const source = read("dropdown-menu.tsx")
		for (const state of ["", "focus:", "data-highlighted:"]) {
			expect(source).toContain(`data-[variant=destructive]:${state}text-red-700`)
			expect(source).toContain(`dark:data-[variant=destructive]:${state}text-red-300`)
		}
		expect(source).toContain("data-[variant=destructive]:*:[svg]:text-red-700")
		expect(source).toContain("dark:data-[variant=destructive]:*:[svg]:text-red-300")
		expect(source).not.toMatch(/data-\[variant=destructive\]:[^ ]*text-destructive/)
		expect(source).toContain("data-[variant=destructive]:focus:bg-destructive/10")
	})

	it("R-1: the light --primary clears WCAG AA with margin on white and on the secondary wash; dark is unchanged", () => {
		const css = read("../../styles/globals.css")
		const light = css.slice(css.indexOf(".light {"))
		const match = light.match(
			/--primary: color-mix\(in srgb, var\(--foreground\) 2%, (#[0-9a-f]{6})\);/i
		)
		expect(match).not.toBeNull()
		// --foreground is #0b2a68 in the light theme; mix 2% of it into the base blue.
		const primary = mixHex("#0b2a68", match![1]!, 0.02)
		// Text on the page/card background (#ffffff) and white text on a primary button.
		expect(contrast(primary, "#ffffff")).toBeGreaterThanOrEqual(5.5)
		// Text-primary on the secondary/muted wash (#eef1f6).
		expect(contrast(primary, "#eef1f6")).toBeGreaterThanOrEqual(4.5)
		const rootBlock = css.slice(css.indexOf(":root"), css.indexOf(".light {"))
		expect(rootBlock).toContain("--primary: #eef1f6;")
		// Dark: the light primary on the dark page and card backgrounds.
		expect(contrast("#eef1f6", "#061530")).toBeGreaterThanOrEqual(7)
		expect(contrast("#eef1f6", "#0a1c3d")).toBeGreaterThanOrEqual(7)
	})

	it("R-8: native checkboxes do not fall back to the low-contrast border-input", () => {
		for (const file of [
			"../../../features/document-review/components/send-review-quote-dialog.tsx",
			"../../../features/document-review/components/hybrid-setup-panel.tsx",
		]) {
			const source = read(file)
			expect(source).not.toMatch(/border-input accent-primary/)
			expect(source).toContain("border-muted-foreground accent-primary")
		}
	})

	it("R-6 and R-7: the live recording pill and the access-days text use the darker steps", () => {
		const banner = read(
			"../../../features/appointments/components/meeting/meeting-recording-status-banner.tsx"
		)
		// Class order is the formatter's business: compare the pill's class tokens, not a string.
		const pill = banner.match(/className="([^"]*\btabular-nums\b[^"]*)"/)?.[1] ?? ""
		const pillClasses = pill.split(/\s+/)
		expect(pillClasses).toContain("text-red-700")
		expect(pillClasses).toContain("dark:text-red-400")
		expect(pillClasses).not.toContain("text-red-600")
		const library = read("../../../features/recordings/components/recordings-content.tsx")
		expect(library).toContain("text-emerald-700 dark:text-emerald-300")
		expect(library).toContain("text-amber-800 dark:text-amber-300")
		expect(library).not.toContain("text-emerald-600 dark:text-emerald-300")
		expect(library).not.toContain("text-amber-600 dark:text-amber-300")
	})
})

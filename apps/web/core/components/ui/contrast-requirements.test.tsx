import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Button } from "./button"
import { Checkbox } from "./checkbox"

const here = path.dirname(fileURLToPath(import.meta.url))
const read = (relative: string) => readFileSync(path.join(here, relative), "utf8")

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

	it("R-1: only the light theme's --primary is darkened by 2% of the foreground; dark is unchanged", () => {
		const css = read("../../styles/globals.css")
		const light = css.slice(css.indexOf(".light {"))
		expect(light).toContain("--primary: color-mix(in srgb, var(--foreground) 2%, #2f6bff);")
		const rootBlock = css.slice(css.indexOf(":root"), css.indexOf(".light {"))
		expect(rootBlock).toContain("--primary: #eef1f6;")
	})

	it("R-6 and R-7: the live recording pill and the access-days text use the darker steps", () => {
		const banner = read(
			"../../../features/appointments/components/meeting/meeting-recording-status-banner.tsx"
		)
		expect(banner).toContain("text-red-700 tabular-nums dark:text-red-400")
		expect(banner).not.toContain("text-red-600 tabular-nums")
		const library = read("../../../features/recordings/components/recordings-content.tsx")
		expect(library).toContain("text-emerald-700 dark:text-emerald-300")
		expect(library).toContain("text-amber-800 dark:text-amber-300")
		expect(library).not.toContain("text-emerald-600 dark:text-emerald-300")
		expect(library).not.toContain("text-amber-600 dark:text-amber-300")
	})
})

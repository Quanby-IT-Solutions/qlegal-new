import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const componentDir = path.join(process.cwd(), "features/dashboard/components")
const enpBento = readFileSync(path.join(componentDir, "enp-dashboard-bento.tsx"), "utf8")
const clientBento = readFileSync(path.join(componentDir, "client-dashboard-bento.tsx"), "utf8")
const enpContent = readFileSync(path.join(componentDir, "enp-dashboard-content.tsx"), "utf8")
const enpHome = readFileSync(path.join(componentDir, "enp-dashboard-home.tsx"), "utf8")

describe("ENP workspace section mirrors the client's", () => {
	it("keeps the ENP My workspace heading", () => {
		// The ENP dashboard previously opened straight into statistics. The client home now uses
		// its own activity layout, so only the ENP section keeps this heading.
		expect(enpBento).toContain(">My workspace<")
		expect(clientBento).not.toContain(">My workspace<")
	})

	it("renders the ENP home from the dashboard", () => {
		expect(enpContent).toContain("<EnpDashboardHome")
		expect(enpHome).toContain("Quick Actions")
		expect(enpHome.indexOf("Quick Actions")).toBeGreaterThan(enpHome.indexOf("Upcoming"))
	})

	it("is not wrapped in the redundant role gate the statistics use", () => {
		// Only role === "enp" reaches this component (dashboard-content routes on it), and
		// lawyer-portal accounts share that role. The home should not copy that dead conditional.
		const homeIndex = enpContent.indexOf("<EnpDashboardHome")
		const precedingLine = enpContent.slice(0, homeIndex).split("\n").slice(-2).join("\n")
		expect(precedingLine).not.toContain('profile.role === "enp"')
		expect(enpHome).not.toContain('profile.role === "enp"')
	})

	it("builds both tiles from the shared bento primitives", () => {
		const section = enpBento.slice(enpBento.indexOf("export function EnpWorkspaceBento"))
		expect(section).toContain("<BentoSectionTitle")
		expect(section).toContain('label="Action required"')
		expect(section).toContain('label="Quick actions"')
	})

	it("keeps the ENP shortcut row separate from the client's QuickAction tiles", () => {
		expect(enpBento).toContain("export function QuickActionRow")
		expect(clientBento).toContain("function QuickAction(")
		expect(clientBento).not.toContain("QuickActionRow")
	})

	it("keeps four ENP shortcuts and five client shortcuts", () => {
		const enpSection = enpBento.slice(enpBento.indexOf("export function EnpWorkspaceBento"))
		const enpRows = enpSection.match(/<QuickActionRow/g)?.length ?? 0
		const clientRows = clientBento.match(/<QuickAction\b/g)?.length ?? 0
		expect(enpRows).toBe(4)
		expect(clientRows).toBe(5)
	})

	it("points its shortcuts at routes an ENP actually has", () => {
		const section = enpBento.slice(enpBento.indexOf("export function EnpWorkspaceBento"))
		for (const href of ["/appointments", "/registry", "/messages"]) {
			expect(section).toContain(`"${href}" as Route`)
		}
		// The notarial book is ENP-only; it must not leak into the client's shortcuts.
		expect(clientBento).not.toContain("/registry")
	})
})

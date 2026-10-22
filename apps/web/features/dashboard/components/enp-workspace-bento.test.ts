import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const componentDir = path.join(process.cwd(), "features/dashboard/components")
const enpBento = readFileSync(path.join(componentDir, "enp-dashboard-bento.tsx"), "utf8")
const clientBento = readFileSync(path.join(componentDir, "client-dashboard-bento.tsx"), "utf8")
const enpContent = readFileSync(path.join(componentDir, "enp-dashboard-content.tsx"), "utf8")

describe("ENP workspace section mirrors the client's", () => {
	it("gives the ENP dashboard the same My workspace heading the client has", () => {
		// The ENP dashboard previously opened straight into statistics, so the two roles read as
		// different products.
		expect(clientBento).toContain(">My workspace<")
		expect(enpBento).toContain(">My workspace<")
	})

	it("renders the section on the ENP dashboard above the statistics", () => {
		expect(enpContent).toContain("<EnpWorkspaceBento")
		expect(enpContent.indexOf("<EnpWorkspaceBento")).toBeLessThan(
			enpContent.indexOf("<EnpActivityBento")
		)
	})

	it("is not wrapped in the redundant role gate the statistics use", () => {
		// Only role === "enp" reaches this component (dashboard-content routes on it), and
		// lawyer-portal accounts share that role. EnpActivityBento still re-checks it; the
		// workspace section should not copy that dead conditional.
		const workspaceIndex = enpContent.indexOf("<EnpWorkspaceBento")
		const precedingLine = enpContent.slice(0, workspaceIndex).split("\n").slice(-2).join("\n")
		expect(precedingLine).not.toContain('profile.role === "enp"')
	})

	it("builds both tiles from the shared bento primitives", () => {
		const section = enpBento.slice(enpBento.indexOf("export function EnpWorkspaceBento"))
		expect(section).toContain("<BentoSectionTitle")
		expect(section).toContain('label="Action required"')
		expect(section).toContain('label="Quick actions"')
	})

	it("shares QuickActionRow with the client instead of duplicating it", () => {
		expect(enpBento).toContain("export function QuickActionRow")
		expect(clientBento).toContain("QuickActionRow")
		expect(clientBento).not.toContain("function QuickActionRow(")
	})

	it("offers the ENP the same number of shortcuts as the client", () => {
		const enpSection = enpBento.slice(enpBento.indexOf("export function EnpWorkspaceBento"))
		const enpRows = enpSection.match(/<QuickActionRow/g)?.length ?? 0
		const clientRows = clientBento.match(/<QuickActionRow/g)?.length ?? 0
		expect(enpRows).toBe(4)
		expect(enpRows).toBe(clientRows)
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

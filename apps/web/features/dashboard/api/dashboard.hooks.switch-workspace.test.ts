import { readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

describe("useSwitchWorkspaceMutation source contract", () => {
	const source = readFileSync(join(__dirname, "dashboard.hooks.ts"), "utf8")

	it("invalidates appointment and document-review caches after workspace switch", () => {
		const fn = source.slice(
			source.indexOf("export function useSwitchWorkspaceMutation"),
			source.indexOf("export function useMaintenanceNoticesQuery")
		)
		expect(fn).toContain("invalidateQueries({ queryKey: api.appointment.key() })")
		expect(fn).toContain("invalidateQueries({ queryKey: api.documentReviewRequest.key() })")
	})
})

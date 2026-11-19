import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * T-008 design §3.7 table row 10: these portal gates ask "can they notarize right now?", so they
 * read the capability (`isConsultationOnlyAccount`), never the Lawyer label.
 */
const GATING_SITES = [
	"appointments/components/appointments-content.tsx",
	"appointments/components/enp-shared-calendar.tsx",
	"available-documents/components/available-documents-content.tsx",
	"document-review/api/scoped-document-review-requests.ts",
	"navigation/components/enp-sidebar-shell.tsx",
	"profile/components/lawyer-unlock-enp-cta.tsx",
	"profile/components/profile-page-content.tsx",
]

describe("consultation-only gating sites (T-008 §3.7)", () => {
	it.each(GATING_SITES)("%s gates on the capability, not the label", file => {
		const source = readFileSync(join(__dirname, "..", "..", file), "utf8")
		expect(source).toContain("isConsultationOnlyAccount(")
		expect(source).not.toMatch(/\bisLawyerAccount\(/)
	})

	it("covers all eight call sites (profile page has two)", () => {
		const total = GATING_SITES.map(
			file =>
				readFileSync(join(__dirname, "..", "..", file), "utf8").match(
					/isConsultationOnlyAccount\(/g
				)?.length ?? 0
		).reduce((a, b) => a + b, 0)
		expect(total).toBe(8)
	})
})

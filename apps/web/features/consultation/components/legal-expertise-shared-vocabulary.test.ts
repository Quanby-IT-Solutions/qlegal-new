import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import { LEGAL_EXPERTISE_FIELDS } from "@repo/contracts"

/**
 * One list, both sides.
 *
 * A client says which fields of law their concern falls under; a lawyer ticks which ones
 * they practise. Those answers are only comparable if they come from the same list — and
 * they did not: the profile offered sixteen named practice areas ("Civil Law", "Family
 * Law", "Property & Real Estate Law") while the client picked from ten grouped ones, so
 * "Civil & Family Law" matched nothing a lawyer had ever ticked.
 *
 * This reads the two sources rather than their rendered output because the failure is
 * structural: someone adds a field to one picker and the other silently stops matching.
 */
const ROOT = join(__dirname, "../../..")

function sourceOf(relative: string): string {
	return readFileSync(join(ROOT, relative), "utf8")
}

describe("the fields of law on both sides of a consultation", () => {
	it("are chosen from the same list", () => {
		const clientPicker = sourceOf(
			"features/consultation/components/legal-expertise-fields-picker.tsx"
		)
		const lawyerProfile = sourceOf("features/profile/components/enp-legal-specializations-card.tsx")

		expect(clientPicker).toContain("LEGAL_EXPERTISE_FIELDS")
		expect(lawyerProfile).toContain("LEGAL_EXPERTISE_FIELDS")
		// The superseded vocabulary must not come back on either side.
		expect(clientPicker).not.toContain("LEGAL_SPECIALIZATION_PRESETS")
		expect(lawyerProfile).not.toContain("LEGAL_SPECIALIZATION_PRESETS")
	})

	it("is the grouped list a client would recognise", () => {
		expect(LEGAL_EXPERTISE_FIELDS).toContain("Civil & Family Law")
		expect(LEGAL_EXPERTISE_FIELDS).toHaveLength(10)
		// Both sides may still hold values outside it — a lawyer's own additions, and the two
		// free-text rows a client can type into — so neither stores a closed enum.
		expect(new Set(LEGAL_EXPERTISE_FIELDS).size).toBe(LEGAL_EXPERTISE_FIELDS.length)
	})
})

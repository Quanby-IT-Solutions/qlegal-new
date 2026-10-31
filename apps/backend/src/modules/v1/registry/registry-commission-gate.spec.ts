import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * The notarial book is ENP-only (enforced by `resolveRegistryEnpUserId` in the
 * controller), but holding the ENP role is not the same as holding a live
 * commission. Anything that records a notarial act or transmits one to the
 * Supreme Court must also require an unexpired, unrevoked commission.
 */
describe("RegistryService commission enforcement", () => {
	const source = readFileSync(join(__dirname, "registry.service.ts"), "utf8")

	function methodSource(start: string, nextMethod: string): string {
		const from = source.indexOf(start)
		const to = source.indexOf(nextMethod)
		expect(from).toBeGreaterThan(-1)
		expect(to).toBeGreaterThan(from)
		return source.slice(from, to)
	}

	it.each([
		["async create(", "async finalizeSessionDraft("],
		["async finalizeSessionDraft(", "private async loadEnpCredentialsForScSync("],
	])("gates %s on government ID and an active commission", (start, nextMethod) => {
		const method = methodSource(start, nextMethod)

		expect(method).toContain("assertGovernmentIdAllowsNotarialActs")
		expect(method).toContain("assertEnpCommissionAllowsNotarialActs")
		expect(method).toContain("ForbiddenException")
	})

	it("blocks Supreme Court sync on a commission that is not active", () => {
		const method = methodSource(
			"private async bulkScSyncInner(",
			"private async syncActToSupremeCourtInner("
		)

		expect(method).toContain("assertEnpCommissionAllowsNotarialActs")
		// A stored commission number alone must not be treated as proof of a live commission.
		const commissionCheckAt = method.indexOf("assertEnpCommissionAllowsNotarialActs")
		const credentialCheckAt = method.indexOf("loadEnpCredentialsForScSync")
		expect(commissionCheckAt).toBeGreaterThan(-1)
		expect(credentialCheckAt).toBeGreaterThan(commissionCheckAt)
	})

	it("records an incomplete act only with government ID and commission", () => {
		expect(source).toContain("async recordIncompleteAct(")
		const method = methodSource("async recordIncompleteAct(", "async voidAct(")

		expect(method).toContain("assertGovernmentIdAllowsNotarialActs")
		expect(method).toContain("assertEnpCommissionAllowsNotarialActs")
	})
})

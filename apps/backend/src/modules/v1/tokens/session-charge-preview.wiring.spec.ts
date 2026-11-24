import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("getSessionChargePreview OFW alignment", () => {
	it("loads appointment location and time multiplier into the lobby estimate", () => {
		const source = readFileSync(join(__dirname, "tokens.service.ts"), "utf8")
		const previewStart = source.indexOf("async getSessionChargePreview(")
		expect(previewStart).toBeGreaterThan(-1)
		const nextMethod = source.indexOf("async getDocumentReviewTokenEstimate(", previewStart + 1)
		const preview = source.slice(previewStart, nextMethod === -1 ? undefined : nextMethod)

		expect(preview).toContain("clientIsInPhilippines: appointments.clientIsInPhilippines")
		expect(preview).toContain("qreditTimeMultiplier: appointments.qreditTimeMultiplier")
		expect(preview).toContain("resolveQreditTimeMultiplier(row.qreditTimeMultiplier)")
		expect(preview).toContain("timeMultiplier,")
		expect(preview).toContain("isInPhilippines: computed.isInPhilippines")
		expect(preview).toContain("isInPhilippines: computed.isInPhilippines,")
		expect(preview).toMatch(/timeMultiplier,?\s*\n\s*availableTokens/)
	})
})

import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("TokensService firm ENP purchase gate wiring", () => {
	const source = readFileSync(join(__dirname, "tokens.service.ts"), "utf8")

	it("blocks firm ENP self-purchase before checkout", () => {
		expect(source).toContain("assertFirmEnpCannotSelfPurchase")
		expect(source).toMatch(
			/async createPurchase\([\s\S]*?await assertFirmEnpCannotSelfPurchase\(ctx\.userId,\s*ctx\.activeContext\)/
		)
	})

	it("requires first-purchase supplement acknowledgement before checkout", () => {
		expect(source).toContain("assertAndRecordTokenPurchaseSupplementAcknowledgement")
		expect(source).toMatch(
			/async createPurchase\([\s\S]*?await assertAndRecordTokenPurchaseSupplementAcknowledgement\(/
		)
	})
})

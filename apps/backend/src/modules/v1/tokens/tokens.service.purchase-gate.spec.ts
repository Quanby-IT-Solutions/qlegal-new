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

	it("uses Billeroo-only purchase when configured (no TLPE Easy Payment Link)", () => {
		expect(source).toContain('provider: "billeroo"')
		expect(source).toContain("Billeroo email invoice")
		expect(source).toContain("billerooPaymentEmail")
		/** Billeroo branch returns before createEasyPaymentLink */
		const billerooOnly = source.indexOf('provider: "billeroo"')
		const tlpeLink = source.indexOf("createEasyPaymentLink")
		expect(billerooOnly).toBeGreaterThan(-1)
		expect(tlpeLink).toBeGreaterThan(billerooOnly)
	})
})

describe("BillerooService ensureCompany skip-synced wiring", () => {
	const source = readFileSync(
		join(__dirname, "../../../services/billeroo/billeroo.service.ts"),
		"utf8"
	)

	it("skips PUT when billerooCompanySyncedAt is set", () => {
		expect(source).toContain("billerooCompanySyncedAt")
		expect(source).toContain("skipping PUT")
		expect(source).toContain("continuing with local company")
	})

	it("exposes firm-admin restock company helper", () => {
		expect(source).toContain("ensureCompanyForFirmRestock")
		expect(source).toContain("ensureFirmCompanyForRestock")
		expect(source).toContain("loadFirmAdminContact")
		expect(source).toContain("userPhoneE164")
	})
})

describe("SubOrgTokensService Billeroo restock wiring", () => {
	const source = readFileSync(
		join(__dirname, "../sub-org-tokens/sub-org-tokens.service.ts"),
		"utf8"
	)

	it("uses Billeroo before TLPE Easy Payment Link for restock", () => {
		expect(source).toContain("ensureCompanyForFirmRestock")
		expect(source).toContain('provider: "billeroo"')
		expect(source).toContain("settleRestockFromBillerooGenerate")
		const billerooOnly = source.indexOf('provider: "billeroo"')
		const tlpeLink = source.indexOf("createEasyPaymentLink")
		expect(billerooOnly).toBeGreaterThan(-1)
		expect(tlpeLink).toBeGreaterThan(billerooOnly)
	})

	it("signals billeroo checkoutMode on brands list", () => {
		expect(source).toContain('checkoutMode: "billeroo"')
	})
})
